def handle(event):
    files = [record["s3"]["object"] for record in event.get("Records", [])]
    return {"files": files, "bytes": sum(item["size"] for item in files)}
