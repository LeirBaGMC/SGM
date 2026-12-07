import asyncio


def pytest_asyncio_loop_factories():
    # Psycopg async necesita un selector en Windows.
    return {"selector": asyncio.SelectorEventLoop}
