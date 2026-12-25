/* eslint-disable no-param-reassign */
import colorNames from 'color-name';

export const rgbRegex = /rgb\((\d+),\s*([\d.]+),\s*([\d.]+)\)/i;
export const hslRegex = /hsl\((\d+),\s*([\d.]+)%,\s*([\d.]+)%\)/i;
export const hexRegex = /#([0-9A-F]{6})/i;
export const hex3Regex = /#([0-9A-F])([0-9A-F])([0-9A-F])/i;

// The colours fixupColorCode reads; it writes any other value as black.
export const isColorCode = (colorCode) =>
  Object.hasOwn(colorNames, colorCode.toLowerCase()) ||
  rgbRegex.test(colorCode) ||
  hslRegex.test(colorCode) ||
  hexRegex.test(colorCode) ||
  hex3Regex.test(colorCode);

// eslint-disable-next-line import/prefer-default-export
export const rgbToHex = (red, green, blue) => {
  const hexColorCode = [red, green, blue]
    .map((x) => {
      // eslint-disable-next-line radix, no-param-reassign
      x = parseInt(x).toString(16);
      return x.length === 1 ? `0${x}` : x;
    })
    .join('');

  return hexColorCode;
};

export const hslToHex = (hue, saturation, luminosity) => {
  hue /= 360;
  saturation /= 100;
  luminosity /= 100;
  // eslint-disable-next-line one-var
  let red, green, blue;
  if (saturation === 0) {
    // eslint-disable-next-line no-multi-assign
    red = green = blue = luminosity; // achromatic
  } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q =
      luminosity < 0.5
        ? luminosity * (1 + saturation)
        : luminosity + saturation - luminosity * saturation;
    const p = 2 * luminosity - q;
    red = hue2rgb(p, q, hue + 1 / 3);
    green = hue2rgb(p, q, hue);
    blue = hue2rgb(p, q, hue - 1 / 3);
  }
  return [red, green, blue]
    .map((x) => {
      const hex = Math.round(x * 255).toString(16);
      return hex.length === 1 ? `0${hex}` : hex;
    })
    .join('');
};

export const hex3ToHex = (red, green, blue) => {
  const hexColorCode = [red, green, blue].map((x) => `${x}${x}`).join('');

  return hexColorCode;
};

export const fixupColorCode = (colorCodeString) => {
  if (Object.hasOwn(colorNames, colorCodeString.toLowerCase())) {
    const [red, green, blue] = colorNames[colorCodeString.toLowerCase()];

    return rgbToHex(red, green, blue);
  }
  if (rgbRegex.test(colorCodeString)) {
    const matchedParts = colorCodeString.match(rgbRegex);
    const red = matchedParts[1];
    const green = matchedParts[2];
    const blue = matchedParts[3];

    return rgbToHex(red, green, blue);
  }
  if (hslRegex.test(colorCodeString)) {
    const matchedParts = colorCodeString.match(hslRegex);
    const hue = matchedParts[1];
    const saturation = matchedParts[2];
    const luminosity = matchedParts[3];

    return hslToHex(hue, saturation, luminosity);
  }
  if (hexRegex.test(colorCodeString)) {
    const matchedParts = colorCodeString.match(hexRegex);

    return matchedParts[1];
  }
  if (hex3Regex.test(colorCodeString)) {
    const matchedParts = colorCodeString.match(hex3Regex);
    const red = matchedParts[1];
    const green = matchedParts[2];
    const blue = matchedParts[3];

    return hex3ToHex(red, green, blue);
  }
  return '000000';
};

export const isLightColor = (hexColor) => {
  const [red, green, blue] = hexColor.match(/../g).map((channel) => Number.parseInt(channel, 16));
  return 0.299 * red + 0.587 * green + 0.114 * blue > 186;
};

// The contrast of two colors, from 1 (the same) to 21, as WCAG 2 defines it.
export const contrastOf = (...hexColors) => {
  const [darker, lighter] = hexColors
    .map((hexColor) => {
      const [red, green, blue] = hexColor.match(/../g).map((channel) => {
        const value = Number.parseInt(channel, 16) / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    })
    .toSorted((left, right) => left - right);
  return (lighter + 0.05) / (darker + 0.05);
};
// Below this, text cannot be read.
export const MINIMUM_CONTRAST = 2;
