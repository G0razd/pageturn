const LINK_TAG = /<(?:\w+:)?a\s[^<>]*>/gi;
const PLAIN_HREF = /\shref\s*=/i;
const XLINK_HREF = /(\s)xlink:(href\s*=)/i;

export const plainSvgLinks = (markup: string) =>
  markup.replace(LINK_TAG, (tag) => (PLAIN_HREF.test(tag) ? tag : tag.replace(XLINK_HREF, "$1$2")));
