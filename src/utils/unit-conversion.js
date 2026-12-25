// Bounded, so that a very long number is read in one go.
export const pixelRegex = /([\d.]{1,30})px/i;
export const percentageRegex = /([\d.]{1,30})%/i;
export const pointRegex = /([\d.]{1,30})pt/i;
export const cmRegex = /([\d.]{1,30})cm/i;
export const inchRegex = /([\d.]{1,30})in/i;

export const pixelToEMU = (pixelValue) => Math.round(pixelValue * 9525);

export const EMUToPixel = (EMUValue) => Math.round(EMUValue / 9525);

export const TWIPToEMU = (TWIPValue) => Math.round(TWIPValue * 635);

export const EMUToTWIP = (EMUValue) => Math.round(EMUValue / 635);

export const pointToTWIP = (pointValue) => Math.round(pointValue * 20);

export const TWIPToPoint = (TWIPValue) => Math.round(TWIPValue / 20);

export const pointToHIP = (pointValue) => Math.round(pointValue * 2);

export const HIPToPoint = (HIPValue) => Math.round(HIPValue / 2);

export const HIPToTWIP = (HIPValue) => Math.round(HIPValue * 10);

export const TWIPToHIP = (TWIPValue) => Math.round(TWIPValue / 10);

export const pixelToTWIP = (pixelValue) => EMUToTWIP(pixelToEMU(pixelValue));

export const TWIPToPixel = (TWIPValue) => EMUToPixel(TWIPToEMU(TWIPValue));

export const pixelToHIP = (pixelValue) => TWIPToHIP(EMUToTWIP(pixelToEMU(pixelValue)));

export const HIPToPixel = (HIPValue) => EMUToPixel(TWIPToEMU(HIPToTWIP(HIPValue)));

export const inchToPoint = (inchValue) => Math.round(inchValue * 72);

export const inchToTWIP = (inchValue) => pointToTWIP(inchToPoint(inchValue));

export const cmToInch = (cmValue) => cmValue * 0.3937008;

export const cmToTWIP = (cmValue) => inchToTWIP(cmToInch(cmValue));

export const pixelToPoint = (pixelValue) => HIPToPoint(pixelToHIP(pixelValue));

export const pointToPixel = (pointValue) => HIPToPixel(pointToHIP(pointValue));

export const EIPToPoint = (EIPValue) => Math.round(EIPValue / 8);

export const pointToEIP = (PointValue) => Math.round(PointValue * 8);

export const pixelToEIP = (pixelValue) => pointToEIP(pixelToPoint(pixelValue));

// A CSS pixel is 3/4 of a point: 6 eighths, exactly (the browser layout's borders).
export const pixelToEIPExact = (pixelValue) => Math.round(Number(pixelValue) * 6);

export const EIPToPixel = (EIPValue) => pointToPixel(EIPToPoint(EIPValue));

export const cmToHIP = (cmValue) => pointToHIP(cmValue * 28.3464567);

export const HIPToCm = (HIPValue) => HIPToPoint(HIPValue) / 28.3464567;

export const inchToHIP = (inchValue) => pointToHIP(inchValue * 72);

export const HIPToInch = (HIPValue) => HIPToPoint(HIPValue) / 72;
