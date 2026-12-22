const query = new URLSearchParams(location.search);
const frame = document.getElementById("frame") as HTMLIFrameElement;
frame.style.width = `${Number(query.get("w") ?? 390)}px`;
frame.style.height = `${Number(query.get("h") ?? 844)}px`;
const passed = new URLSearchParams(query);
passed.delete("w");
passed.delete("h");
passed.delete("hash");
frame.src = `./app.html${passed.size ? `?${passed}` : ""}${query.get("hash") ? `#${query.get("hash")}` : ""}`;
