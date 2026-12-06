function handler(event) {
  var request = event.request;
  // No transforma peticiones API ni nombres de archivos estáticos.
  if (request.uri === '/api' || request.uri.indexOf('/api/') === 0) return request;
  var last = request.uri.substring(request.uri.lastIndexOf('/') + 1);
  if (last.indexOf('.') === -1) request.uri = '/index.html';
  return request;
}
