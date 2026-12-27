export function parseHash() {
  const raw = window.location.hash.replace(/^#/, "") || "/home";
  const [pathPart, queryPart] = raw.split("?");
  const segments = pathPart.split("/").filter(Boolean);
  const params = new URLSearchParams(queryPart || "");
  return { raw, path: "/" + segments.join("/"), segments, params };
}

export function navigate(path) {
  const target = path.startsWith("#") ? path : `#${path}`;
  if (window.location.hash === target) {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    window.location.hash = target;
  }
}

export function onRouteChange(handler) {
  window.addEventListener("hashchange", () => handler(parseHash()));
  handler(parseHash());
}
