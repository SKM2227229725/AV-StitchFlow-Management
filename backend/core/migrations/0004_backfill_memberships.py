from django.conf import settings
from django.db import migrations


def backfill_memberships(apps, schema_editor):
    Shop = apps.get_model("core", "Shop")
    ShopMember = apps.get_model("core", "ShopMember")
    app_label, model_name = settings.AUTH_USER_MODEL.split(".")
    User = apps.get_model(app_label, model_name)

    # Ensure existing ShopMember rows are OWNER and ACTIVE
    ShopMember.objects.all().update(role="OWNER", status="ACTIVE")

    # Ensure at least one default shop exists if there are superusers or business rows
    shop = Shop.objects.order_by("id").first()
    if shop is None and User.objects.filter(is_superuser=True).exists():
        shop = Shop.objects.create(name="Default Shop", code="DEFAULT")

    if shop is not None:
        for su in User.objects.filter(is_superuser=True):
            ShopMember.objects.get_or_create(
                user=su,
                shop=shop,
                defaults={"role": "OWNER", "status": "ACTIVE"},
            )


def reverse_noop(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0003_auditlog_clerkidentity_invitation_and_more"),
    ]

    operations = [
        migrations.RunPython(backfill_memberships, reverse_noop),
    ]
