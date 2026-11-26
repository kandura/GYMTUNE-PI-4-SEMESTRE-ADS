from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade():
    op.create_index("ix_sessao_usuario_expira_em", "sessao_usuario", ["expira_em"])
    op.create_index("ix_sessao_usuario_usuario_id", "sessao_usuario", ["usuario_id"])


def downgrade():
    op.drop_index("ix_sessao_usuario_usuario_id", table_name="sessao_usuario")
    op.drop_index("ix_sessao_usuario_expira_em", table_name="sessao_usuario")
