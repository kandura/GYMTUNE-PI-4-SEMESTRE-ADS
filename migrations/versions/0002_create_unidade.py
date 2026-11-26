from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "unidade",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("nome", sa.String(150), nullable=False),
    )
    unidade = sa.table("unidade", sa.column("nome", sa.String(150)))
    op.bulk_insert(unidade, [{"nome": "Unidade de demonstração"}])
    op.add_column("usuario", sa.Column("unidade_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "fk_usuario_unidade_id",
        "usuario",
        "unidade",
        ["unidade_id"],
        ["id"],
    )


def downgrade():
    op.drop_constraint("fk_usuario_unidade_id", "usuario", type_="foreignkey")
    op.drop_column("usuario", "unidade_id")
    op.drop_table("unidade")
