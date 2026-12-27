const DEPLOYMENT_HOST = /^pageturn-ebook-reader(?:-[a-z0-9-]+)?\.vercel\.app$/;

const bareHost = (url: URL) => url.hostname.toLowerCase().replace(/\.$/, "");

export const calledByAnotherSite = (headers: Headers) => {
  const site = headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin";
};

export const isOwnAddress = (target: URL, proxy: URL) => {
  const host = bareHost(target);
  return host === bareHost(proxy) || DEPLOYMENT_HOST.test(host);
};
