var DAY = "/dzien";

function handler(event) {
  var request = event.request;
  var uri = request.uri;

  if (uri === DAY) {
    return {
      statusCode: 301,
      statusDescription: "Moved Permanently",
      headers: { location: { value: DAY + "/" } },
    };
  }

  var lastSlash = uri.lastIndexOf("/");
  var lastSegment = uri.substring(lastSlash + 1);

  if (lastSegment.indexOf(".") === -1) {
    request.uri = uri.indexOf(DAY + "/") === 0 ? DAY + "/index.html" : "/index.html";
  }

  return request;
}
