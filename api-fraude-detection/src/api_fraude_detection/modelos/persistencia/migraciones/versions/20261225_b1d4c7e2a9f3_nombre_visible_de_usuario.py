"""nombre visible de usuario

Revisión: b1d4c7e2a9f3
Anterior: 6f203d66b7e8
Fecha: 2026-12-25 04:50:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b1d4c7e2a9f3"
down_revision: str | None = "6f203d66b7e8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("usuarios", sa.Column("nombre", sa.String(length=80), server_default="", nullable=False))


def downgrade() -> None:
    op.drop_column("usuarios", "nombre")
