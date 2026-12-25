// A file with one of these does not open in Word.
const notAllowedInXML = /[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu;
export const removeNotAllowedInXML = (xml) => xml.replaceAll(notAllowedInXML, '');

export const escapeXml = (str) => {
  return removeNotAllowedInXML(String(str))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
};
