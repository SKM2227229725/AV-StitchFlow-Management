from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from core.models import Shop, ShopMember


class Command(BaseCommand):
    help = "Create a shop and its owner login."

    def add_arguments(self, p):
        for a in ("username", "password", "shop-name", "code"):
            p.add_argument("--" + a, required=True)
        p.add_argument("--phone", default="")

    def handle(self, *a, **o):
        shop, _ = Shop.objects.get_or_create(code=o["code"].upper(), defaults={"name": o["shop_name"], "phone": o["phone"]})
        user = get_user_model().objects.create_user(o["username"], password=o["password"])
        ShopMember.objects.create(user=user, shop=shop)
        self.stdout.write(self.style.SUCCESS(f"Created {shop.name} ({shop.code}) with owner {user.username}"))
