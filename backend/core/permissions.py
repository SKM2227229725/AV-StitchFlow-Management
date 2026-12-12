from rest_framework import permissions


class IsShopMember(permissions.BasePermission):
    """Authenticated user that belongs to a shop. Every query is then scoped to that shop."""
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and hasattr(request.user, "membership"))
