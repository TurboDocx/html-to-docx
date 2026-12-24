/**
 * Images made to order. The converter measures an image from its header alone, so a header with the
 * right numbers in it is all a test needs.
 */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * A PNG header declaring a size.
 * @param {object} size The size to declare.
 * @param {number} size.width Its width in pixels.
 * @param {number} size.height Its height in pixels.
 * @returns {Buffer} The signature and the IHDR chunk.
 */
export const pngOfSize = ({ width, height }) => {
  const header = Buffer.alloc(25);
  header.writeUInt32BE(13, 0);
  header.write('IHDR', 4, 'latin1');
  header.writeUInt32BE(width, 8);
  header.writeUInt32BE(height, 12);
  header.set([8, 6, 0, 0, 0], 16);
  return Buffer.concat([Buffer.from(PNG_SIGNATURE), header]);
};

/**
 * Any content as a base64 data URL.
 * @param {object} image What to encode.
 * @param {string} [image.type] Its MIME type.
 * @param {Buffer|string} image.content Its bytes or text.
 * @returns {string} The data URL.
 */
export const dataUrl = ({ type = 'image/png', content }) =>
  `data:${type};base64,${Buffer.from(content).toString('base64')}`;

/**
 * The data URL of a PNG that declares a size.
 * @param {number} width Its width in pixels.
 * @param {number} height Its height in pixels.
 * @returns {string} The data URL.
 */
export const pngUrl = (width, height) => dataUrl({ content: pngOfSize({ width, height }) });
