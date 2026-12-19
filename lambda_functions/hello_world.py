def handle(event):
    return {"message": "Hello, " + str(event.get("name", "world")) + "!"}
