import hashlib
import re
import secrets
from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from .models import AuditLog, Invitation, Shop, ShopMember
from .permissions import IsWorkspaceAdminOrOwner, resolve_workspace


class WorkspaceCreateThrottle(ScopedRateThrottle):
    scope = "workspace_create"


def _generate_unique_shop_code(name: str) -> str:
    base = re.sub(r"[^A-Z0-9]", "", (name or "SHOP").upper())[:4] or "SHOP"
    for _ in range(20):
        suffix = secrets.token_hex(2).upper()
        code = f"{base}{suffix}"[:8]
        if not Shop.objects.filter(code=code).exists():
            return code
    return secrets.token_hex(4).upper()[:8]


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
@throttle_classes([WorkspaceCreateThrottle])
def create_workspace(request):
    name = (request.data.get("name") or "").strip()
    phone = (request.data.get("phone") or "").strip()
    address = (request.data.get("address") or "").strip()

    if not name:
        return Response({"detail": "Workspace name is required."}, status=status.HTTP_400_BAD_REQUEST)

    if ShopMember.objects.filter(user=request.user, status=ShopMember.Status.ACTIVE).exists():
        return Response(
            {"detail": "You already belong to an active workspace.", "code": "WORKSPACE_EXISTS"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    with transaction.atomic():
        code = _generate_unique_shop_code(name)
        shop = Shop.objects.create(name=name, code=code, phone=phone, address=address)
        ShopMember.objects.create(
            user=request.user,
            shop=shop,
            role=ShopMember.Role.OWNER,
            status=ShopMember.Status.ACTIVE,
        )
        AuditLog.objects.create(
            shop=shop,
            actor=request.user,
            action="WORKSPACE_CREATED",
            details={"name": name, "code": code},
        )

    return Response(
        {
            "id": shop.id,
            "name": shop.name,
            "code": shop.code,
            "phone": shop.phone,
            "role": ShopMember.Role.OWNER,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET"])
@permission_classes([IsWorkspaceAdminOrOwner])
def list_members(request):
    shop = resolve_workspace(request).shop
    members = (
        ShopMember.objects.select_related("user", "user__clerk_identity")
        .filter(shop=shop)
        .order_by("id")
    )
    data = []
    for m in members:
        email = m.user.email
        if not email and hasattr(m.user, "clerk_identity"):
            email = m.user.clerk_identity.email
        data.append(
            {
                "id": m.id,
                "user_id": m.user_id,
                "username": m.user.username,
                "email": email,
                "role": m.role,
                "status": m.status,
            }
        )
    return Response(data)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsWorkspaceAdminOrOwner])
def manage_member(request, member_id: int):
    actor_membership = resolve_workspace(request)
    shop = actor_membership.shop

    target = ShopMember.objects.filter(id=member_id, shop=shop).first()
    if target is None:
        return Response({"detail": "Member not found."}, status=status.HTTP_404_NOT_FOUND)

    # ADMIN cannot modify or remove an OWNER
    if actor_membership.role == ShopMember.Role.ADMIN and target.role == ShopMember.Role.OWNER:
        return Response({"detail": "Admins cannot modify or remove an Owner."}, status=status.HTTP_403_FORBIDDEN)

    if request.method == "DELETE":
        if target.role == ShopMember.Role.OWNER:
            owner_count = ShopMember.objects.filter(
                shop=shop, role=ShopMember.Role.OWNER, status=ShopMember.Status.ACTIVE
            ).count()
            if owner_count <= 1:
                return Response(
                    {"detail": "Cannot remove the last Owner of a workspace."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        target.delete()
        AuditLog.objects.create(
            shop=shop,
            actor=request.user,
            action="MEMBER_REMOVED",
            details={"target_user_id": target.user_id},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

    # PATCH: role update
    new_role = (request.data.get("role") or "").strip().upper()
    if new_role not in (ShopMember.Role.OWNER, ShopMember.Role.ADMIN, ShopMember.Role.STAFF):
        return Response({"detail": "Invalid role."}, status=status.HTTP_400_BAD_REQUEST)

    if actor_membership.role == ShopMember.Role.ADMIN and new_role == ShopMember.Role.OWNER:
        return Response({"detail": "Admins cannot grant Owner role."}, status=status.HTTP_403_FORBIDDEN)

    if target.role == ShopMember.Role.OWNER and new_role != ShopMember.Role.OWNER:
        owner_count = ShopMember.objects.filter(
            shop=shop, role=ShopMember.Role.OWNER, status=ShopMember.Status.ACTIVE
        ).count()
        if owner_count <= 1:
            return Response(
                {"detail": "Cannot demote the last Owner of a workspace."},
                status=status.HTTP_400_BAD_REQUEST,
            )

    target.role = new_role
    target.save(update_fields=["role"])
    AuditLog.objects.create(
        shop=shop,
        actor=request.user,
        action="MEMBER_ROLE_CHANGED",
        details={"target_user_id": target.user_id, "new_role": new_role},
    )
    return Response({"id": target.id, "role": target.role, "status": target.status})


@api_view(["POST"])
@permission_classes([IsWorkspaceAdminOrOwner])
def create_invitation(request):
    actor_membership = resolve_workspace(request)
    shop = actor_membership.shop

    email = (request.data.get("email") or "").strip().lower()
    role = (request.data.get("role") or ShopMember.Role.STAFF).strip().upper()

    if not email:
        return Response({"detail": "Email is required."}, status=status.HTTP_400_BAD_REQUEST)
    if role not in (ShopMember.Role.OWNER, ShopMember.Role.ADMIN, ShopMember.Role.STAFF):
        return Response({"detail": "Invalid role."}, status=status.HTTP_400_BAD_REQUEST)
    if actor_membership.role == ShopMember.Role.ADMIN and role == ShopMember.Role.OWNER:
        return Response({"detail": "Admins cannot invite an Owner."}, status=status.HTTP_403_FORBIDDEN)

    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
    expires_at = timezone.now() + timedelta(days=7)

    inv = Invitation.objects.create(
        shop=shop,
        email=email,
        role=role,
        token_hash=token_hash,
        expires_at=expires_at,
        created_by=request.user,
    )
    return Response(
        {
            "id": inv.id,
            "email": inv.email,
            "role": inv.role,
            "token": raw_token,
            "expires_at": inv.expires_at,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def accept_invitation(request):
    raw_token = (request.data.get("token") or "").strip()
    if not raw_token:
        return Response({"detail": "Invitation token is required."}, status=status.HTTP_400_BAD_REQUEST)

    token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
    with transaction.atomic():
        inv = (
            Invitation.objects.select_for_update()
            .select_related("shop")
            .filter(token_hash=token_hash, accepted_at__isnull=True)
            .first()
        )
        if inv is None or inv.expires_at < timezone.now():
            return Response({"detail": "Invalid or expired invitation."}, status=status.HTTP_400_BAD_REQUEST)

        membership, _ = ShopMember.objects.update_or_create(
            user=request.user,
            shop=inv.shop,
            defaults={"role": inv.role, "status": ShopMember.Status.ACTIVE},
        )
        inv.accepted_at = timezone.now()
        inv.save(update_fields=["accepted_at"])
        AuditLog.objects.create(
            shop=inv.shop,
            actor=request.user,
            action="INVITATION_ACCEPTED",
            details={"invitation_id": inv.id, "role": inv.role},
        )

    return Response(
        {
            "shop": {"id": inv.shop.id, "name": inv.shop.name, "code": inv.shop.code},
            "role": membership.role,
        }
    )
