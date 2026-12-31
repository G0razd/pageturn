const LINK_TAG = /<(?:\w+:)?a\s[^<>]*>/gi;
const PLAIN_HREF = /\shref\s*=/i;
const XLINK_HREF = /(\s)xlink:(href\s*=)/i;

const PICTURE_TAG = /<(?:\w+:)?image\s[^<>]*>/gi;
const PREFIXED_HREF = /\s[\w-]+:href\s*=\s*(?:"[^"]*"|'[^']*')/gi;
const DECLARED_XLINK = /\sxmlns:xlink\s*=/i;
const XLINK_DECLARATION = ' xmlns:xlink="http://www.w3.org/1999/xlink"';

export const xlinkSvgPictures = (markup: string) =>
  markup.replace(PICTURE_TAG, (tag) =>
    PLAIN_HREF.test(tag)
      ? tag
          .replace(PREFIXED_HREF, "")
          .replace(PLAIN_HREF, `${DECLARED_XLINK.test(tag) ? "" : XLINK_DECLARATION} xlink:href=`)
      : tag,
  );

export const plainSvgLinks = (markup: string) =>
  markup.replace(LINK_TAG, (tag) => (PLAIN_HREF.test(tag) ? tag : tag.replace(XLINK_HREF, "$1$2")));
