from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission


class IsSuperAdmin(BasePermission):
    message = "Solo el superadministrador tiene permiso para esta acción."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_superadmin
        )


class IsStoreAdminOrSuperAdmin(BasePermission):
    message = "Se requiere rol de administrador de tienda o superadministrador."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.is_superadmin or request.user.is_store_admin)
        )


class IsCashierOrAbove(BasePermission):
    message = "Debes iniciar sesión con un rol válido."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)


def resolve_authorized_store_ids(user, requested_store_id=None) -> list[int]:
    """
    Devuelve los IDs de tiendas autorizados para el usuario.
    Si requested_store_id viene especificado, valida aislamiento estricto en backend.
    """
    accessible = list(user.accessible_store_ids())
    if requested_store_id is None or requested_store_id == "" or requested_store_id == "all":
        if not user.is_superadmin and not accessible:
            raise PermissionDenied("No tienes tiendas asignadas.")
        return accessible

    try:
        store_id = int(requested_store_id)
    except (TypeError, ValueError) as exc:
        raise PermissionDenied("Identificador de tienda inválido.") from exc

    if store_id not in accessible:
        raise PermissionDenied("No tienes acceso a la tienda solicitada.")
    return [store_id]
