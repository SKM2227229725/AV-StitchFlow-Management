from django.utils import timezone
from rest_framework import serializers
from .models import Conversation, Customer, Message, Notification, Order, OrderItem, StatusHistory, normalize_mobile


class MobileField(serializers.CharField):
    def to_internal_value(self, data):
        try:
            return normalize_mobile(super().to_internal_value(data))
        except ValueError as e:
            raise serializers.ValidationError(str(e))

    def to_representation(self, value):
        return "+" + value


class CustomerSerializer(serializers.ModelSerializer):
    mobile = MobileField()
    orders_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Customer
        fields = ["id", "name", "mobile", "address", "orders_count", "created_at"]
        read_only_fields = ["created_at"]


class ItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ["id", "garment_type", "quantity", "measurements", "colour", "design", "instructions", "photo"]
        read_only_fields = ["photo"]
        extra_kwargs = {"quantity": {"min_value": 1}}


class OrderCreateSerializer(serializers.Serializer):
    customer_name = serializers.CharField(max_length=120)
    mobile = MobileField()
    address = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_delivery = serializers.DateField()
    items = ItemSerializer(many=True, allow_empty=False)

    def validate_expected_delivery(self, v):
        if v < timezone.localdate():
            raise serializers.ValidationError("Delivery date cannot be in the past.")
        return v


class PhotoSerializer(serializers.Serializer):
    photo = serializers.ImageField()

    def validate_photo(self, f):
        if f.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("Photo must be under 5 MB.")
        return f


class HistorySerializer(serializers.ModelSerializer):
    label = serializers.SerializerMethodField()

    class Meta:
        model = StatusHistory
        fields = ["status", "label", "note", "at"]

    def get_label(self, o):
        return Order.LABELS.get(o.status, o.status)


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "kind", "status", "error", "sent_at"]


class OrderSerializer(serializers.ModelSerializer):
    customer = CustomerSerializer(read_only=True)
    items = ItemSerializer(many=True, read_only=True)
    status_label = serializers.SerializerMethodField()
    history = HistorySerializer(many=True, read_only=True)
    notifications = NotificationSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = ["id", "number", "customer", "expected_delivery", "status", "status_label",
                  "items", "history", "notifications", "created_at"]

    def get_status_label(self, o):
        return Order.LABELS[o.status]


class OrderListSerializer(OrderSerializer):
    class Meta(OrderSerializer.Meta):
        fields = ["id", "number", "customer", "expected_delivery", "status", "status_label", "created_at"]


class MessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Message
        fields = ["id", "direction", "sender", "body", "created_at"]


class ConversationSerializer(serializers.ModelSerializer):
    customer_name = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = ["id", "phone", "customer_name", "mode", "needs_attention", "last_message", "last_message_at"]

    def get_customer_name(self, c):
        return c.customer.name if c.customer_id else ""

    def get_last_message(self, c):
        m = c.messages.order_by("-id").first()
        return m.body[:80] if m else ""
