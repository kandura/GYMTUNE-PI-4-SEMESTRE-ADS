from alembic import op
import sqlalchemy as sa

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("usuario", sa.Column("identificador_sessao", sa.String(32), nullable=True))
    dialect = op.get_context().dialect.name
    if dialect == "postgresql":
        op.execute("UPDATE usuario SET identificador_sessao = replace(CAST(gen_random_uuid() AS text), '-', '')")
    elif dialect == "sqlite":
        op.execute("UPDATE usuario SET identificador_sessao = lower(hex(randomblob(16)))")
    else:
        raise RuntimeError("Banco de dados sem suporte para migration do identificador de sessao.")
    with op.batch_alter_table("usuario") as batch:
        batch.alter_column("identificador_sessao", existing_type=sa.String(32), nullable=False)
        batch.create_unique_constraint("uq_usuario_identificador_sessao", ["identificador_sessao"])


def downgrade():
    with op.batch_alter_table("usuario") as batch:
        batch.drop_constraint("uq_usuario_identificador_sessao", type_="unique")
        batch.drop_column("identificador_sessao")
