# Repositories data-access package
from .user_repository import (
    ensure_user_table_exists,
    get_user_by_id,
    get_user_by_email,
    get_user_by_username,
    get_user_by_identifier,
    create_user,
    update_password
)
