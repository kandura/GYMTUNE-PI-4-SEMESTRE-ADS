from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "tentativa_login",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), primary_key=True),
        sa.Column("conta_hash", sa.String(64), nullable=False),
        sa.Column("origem_hash", sa.String(64), nullable=False),
        sa.Column("instante", sa.Float(), nullable=False),
    )
    op.create_index("ix_tentativa_login_conta_instante", "tentativa_login", ["conta_hash", "instante"])
    op.create_index("ix_tentativa_login_origem_instante", "tentativa_login", ["origem_hash", "instante"])
    op.create_index("ix_tentativa_login_instante", "tentativa_login", ["instante"])


def downgrade():
    op.drop_table("tentativa_login")
