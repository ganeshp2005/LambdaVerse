import os


def authorized(event):
    claims = (
        event.get("requestContext", {})
        .get("authorizer", {})
        .get("jwt", {})
        .get("claims", {})
    )
    return bool(os.getenv("OWNER")) and claims.get("sub") == os.environ["OWNER"]
