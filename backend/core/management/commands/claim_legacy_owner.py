from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from core.models import AuditLog, ClerkIdentity

User = get_user_model()


class Command(BaseCommand):
    help = "Manually link a Clerk user ID to an existing legacy Django user by email."

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True, help="Email of the existing Django user")
        parser.add_argument("--clerk-user-id", required=True, help="Clerk user_id (sub)")

    def handle(self, *args, **options):
        email = options["email"].strip().lower()
        clerk_user_id = options["clerk_user_id"].strip()

        with transaction.atomic():
            if ClerkIdentity.objects.filter(clerk_user_id=clerk_user_id).exists():
                raise CommandError(f"Clerk user {clerk_user_id} is already linked.")

            user = (
                User.objects.select_for_update(of=("self",))
                .filter(email__iexact=email, clerk_identity__isnull=True)
                .order_by("-is_superuser", "id")
                .first()
            )
            if user is None:
                raise CommandError(f"No unlinked Django user found with email {email}.")

            ClerkIdentity.objects.create(
                user=user,
                clerk_user_id=clerk_user_id,
                email=email,
            )
            AuditLog.objects.create(
                actor=user,
                action="LEGACY_OWNER_CLAIMED_CLI",
                details={"clerk_user_id": clerk_user_id, "email": email},
            )

        self.stdout.write(self.style.SUCCESS(f"Linked {clerk_user_id} -> user {user.username} (id={user.id})"))
