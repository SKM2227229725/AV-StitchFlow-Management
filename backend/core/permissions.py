from django.conf import settings
from rest_framework import permissions
from rest_framework.exceptions import PermissionDenied

from .models import ShopMember


class NoWorkspaceException(PermissionDenied):
    default_detail = {"detail": "No active workspace membership.", "code": "NO_WORKSPACE"}
    default_code = "NO_WORKSPACE"


def resolve_workspace(request):
    """Resolve and validate the active workspace from X-Workspace-Id or first active membership."""
    if getattr(request, "workspace", None) is not None and getattr(request, "membership", None) is not None:
        return request.membership

    qs = ShopMember.objects.select_related("shop").filter(
        user=request.user,
        status=ShopMember.Status.ACTIVE,
    )
    ws_header = request.META.get("HTTP_X_WORKSPACE_ID", "").strip()
    if ws_header:
        try:
            ws_id = int(ws_header)
        except ValueError:
            raise PermissionDenied("Invalid X-Workspace-Id header.")
        membership = qs.filter(shop_id=ws_id).first()
        if membership is None:
            raise PermissionDenied("You do not have access to this workspace.")
    else:
        membership = qs.order_by("id").first()
        if membership is None:
            raise NoWorkspaceException()

    request.workspace = membership.shop
    request.membership = membership
    return membership


class IsShopMember(permissions.BasePermission):
    """Authenticated user with an active workspace membership."""

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        resolve_workspace(request)
        return True


class IsWorkspaceOwner(permissions.BasePermission):
    """Requires OWNER role in the active workspace."""

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        membership = resolve_workspace(request)
        return membership.role == ShopMember.Role.OWNER


class IsWorkspaceAdminOrOwner(permissions.BasePermission):
    """Requires OWNER or ADMIN role in the active workspace."""

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        membership = resolve_workspace(request)
        return membership.role in (ShopMember.Role.OWNER, ShopMember.Role.ADMIN)


class IsWhatsAppEnabledWorkspace(permissions.BasePermission):
    """Only the configured WHATSAPP_SHOP_CODE workspace can access WhatsApp endpoints."""

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        membership = resolve_workspace(request)
        wa_code = getattr(settings, "WHATSAPP_SHOP_CODE", "")
        return bool(wa_code and membership.shop.code == wa_code)
