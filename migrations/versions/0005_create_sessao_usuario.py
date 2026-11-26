from alembic import op
import sqlalchemy as sa

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "sessao_usuario",
        sa.Column("identificador_hash", sa.String(64), primary_key=True),
        sa.Column("usuario_id", sa.Integer(), sa.ForeignKey("usuario.id", ondelete="CASCADE"), nullable=False),
        sa.Column("expira_em", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade():
    op.drop_table("sessao_usuario")
