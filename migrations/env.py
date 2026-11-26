from alembic import context

from app.database import Base, get_engine, get_settings
from app.users import Usuario

target_metadata = Base.metadata


def run_migrations_offline():
    database_url = get_settings().database_url
    if database_url is None:
        raise RuntimeError("Configure DATABASE_URL antes de executar migrations.")
    context.configure(
        url=database_url.get_secret_value(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online():
    with get_engine().connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()