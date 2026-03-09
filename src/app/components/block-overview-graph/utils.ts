import {
  feeLevels,
  defaultMempoolFeeColors,
  contrastMempoolFeeColors,
} from '@app/app.constants';
import { Color } from '@components/block-overview-graph/sprite-types';
import TxView from '@components/block-overview-graph/tx-view';
import { TransactionFlags } from '@app/shared/filters.utils';

export function hexToColor(hex: string): Color {
  return {
    r: parseInt(hex.slice(0, 2), 16) / 255,
    g: parseInt(hex.slice(2, 4), 16) / 255,
    b: parseInt(hex.slice(4, 6), 16) / 255,
    a: hex.length > 6 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
  };
}

export function colorToHex(color: Color): string {
  return [color.r, color.g, color.b]
    .map((c) => Math.max(0, Math.min(Math.round(c * 255), 255)).toString(16))
    .join('');
}

export function desaturate(color: Color, amount: number): Color {
  const gray = (color.r + color.g + color.b) / 6;
  return {
    r: color.r + (gray - color.r) * amount,
    g: color.g + (gray - color.g) * amount,
    b: color.b + (gray - color.b) * amount,
    a: color.a,
  };
}

export function darken(color: Color, amount: number): Color {
  return {
    r: color.r * amount,
    g: color.g * amount,
    b: color.b * amount,
    a: color.a,
  };
}

export function mix(color1: Color, color2: Color, amount: number): Color {
  // clamp to 0-1
  amount = Math.max(0, Math.min(amount, 1));
  return {
    r: color1.r * (1 - amount) + color2.r * amount,
    g: color1.g * (1 - amount) + color2.g * amount,
    b: color1.b * (1 - amount) + color2.b * amount,
    a: color1.a * (1 - amount) + color2.a * amount,
  };
}

export function setOpacity(color: Color, opacity: number): Color {
  return {
    ...color,
    a: opacity,
  };
}

interface ColorPalette {
  base: Color[];
  audit: Color[];
  marginal: Color[];
  baseLevel: (tx: TxView, rate: number, time: number) => number;
}

// precomputed colors
const defaultColors: { [key: string]: ColorPalette } = {
  fee: {
    base: defaultMempoolFeeColors.map(hexToColor),
    audit: [],
    marginal: [],
    baseLevel: (tx: TxView, rate: number) =>
      feeLevels.findIndex((feeLvl) => Math.max(0, rate) < feeLvl) - 1,
  },
};
for (const key in defaultColors) {
  const base = defaultColors[key].base;
  defaultColors[key].audit = base.map((color) =>
    darken(desaturate(color, 0.3), 0.9)
  );
  defaultColors[key].marginal = base.map((color) =>
    darken(desaturate(color, 0.8), 1.1)
  );
  defaultColors['unmatched' + key] = {
    base: defaultColors[key].base.map((c) => setOpacity(c, 0.2)),
    audit: defaultColors[key].audit.map((c) => setOpacity(c, 0.2)),
    marginal: defaultColors[key].marginal.map((c) => setOpacity(c, 0.2)),
    baseLevel: defaultColors[key].baseLevel,
  };
}

export { defaultColors as defaultColors };

export const defaultAuditColors = {
  censored: hexToColor('f344df'),
  missing: darken(desaturate(hexToColor('f344df'), 0.3), 0.7),
  added: hexToColor('0099ff'),
  added_prioritized: darken(desaturate(hexToColor('0099ff'), 0.15), 0.85),
  prioritized: darken(desaturate(hexToColor('0099ff'), 0.3), 0.7),
  accelerated: hexToColor('8f5ff6'),
};

const contrastColors: { [key: string]: ColorPalette } = {
  fee: {
    base: contrastMempoolFeeColors.map(hexToColor),
    audit: [],
    marginal: [],
    baseLevel: (tx: TxView, rate: number) =>
      feeLevels.findIndex((feeLvl) => Math.max(0, rate) < feeLvl) - 1,
  },
};
for (const key in contrastColors) {
  const base = contrastColors[key].base;
  contrastColors[key].audit = base.map((color) =>
    darken(desaturate(color, 0.3), 0.9)
  );
  contrastColors[key].marginal = base.map((color) =>
    darken(desaturate(color, 0.8), 1.1)
  );
  contrastColors['unmatched' + key] = {
    base: contrastColors[key].base.map((c) => setOpacity(c, 0.2)),
    audit: contrastColors[key].audit.map((c) => setOpacity(c, 0.2)),
    marginal: contrastColors[key].marginal.map((c) => setOpacity(c, 0.2)),
    baseLevel: contrastColors[key].baseLevel,
  };
}

export { contrastColors as contrastColors };

export const contrastAuditColors = {
  censored: hexToColor('ffa8ff'),
  missing: darken(desaturate(hexToColor('ffa8ff'), 0.3), 0.7),
  added: hexToColor('00bb98'),
  added_prioritized: darken(desaturate(hexToColor('00bb98'), 0.15), 0.85),
  prioritized: darken(desaturate(hexToColor('00bb98'), 0.3), 0.7),
  accelerated: hexToColor('8f5ff6'),
};

export function defaultColorFunction(
  tx: TxView,
  colors: {
    base: Color[];
    audit: Color[];
    marginal: Color[];
    baseLevel: (tx: TxView, rate: number, time: number) => number;
  } = defaultColors.fee,
  auditColors: { [status: string]: Color } = defaultAuditColors,
  relativeTime?: number
): Color {
  const rate = tx.fee / tx.vsize; // color by simple single-tx fee rate
  const levelIndex = colors.baseLevel(
    tx,
    rate,
    relativeTime || Date.now() / 1000
  );
  const levelColor =
    colors.base[levelIndex] || colors.base[defaultMempoolFeeColors.length - 1];
  // Normal mode
  if (!tx.scene?.highlightingEnabled) {
    if (tx.acc) {
      return auditColors.accelerated;
    } else {
      return levelColor;
    }
    return levelColor;
  }
  // Block audit
  switch (tx.status) {
    case 'censored':
      return auditColors.censored;
    case 'missing':
    case 'sigop':
    case 'rbf':
      return (
        colors.marginal[levelIndex] ||
        colors.marginal[defaultMempoolFeeColors.length - 1]
      );
    case 'fresh':
    case 'freshcpfp':
      return auditColors.missing;
    case 'added':
      return auditColors.added;
    case 'added_prioritized':
      return auditColors.added_prioritized;
    case 'prioritized':
      return auditColors.prioritized;
    case 'added_deprioritized':
      return auditColors.added_prioritized;
    case 'deprioritized':
      return auditColors.prioritized;
    case 'selected':
      return (
        colors.marginal[levelIndex] ||
        colors.marginal[defaultMempoolFeeColors.length - 1]
      );
    case 'accelerated':
      return auditColors.accelerated;
    case 'found':
      if (tx.context === 'projected') {
        return (
          colors.audit[levelIndex] ||
          colors.audit[defaultMempoolFeeColors.length - 1]
        );
      } else {
        return levelColor;
      }
    default:
      if (tx.acc) {
        return auditColors.accelerated;
      } else {
        return levelColor;
      }
  }
}

export function contrastColorFunction(
  tx: TxView,
  colors: {
    base: Color[];
    audit: Color[];
    marginal: Color[];
    baseLevel: (tx: TxView, rate: number, time: number) => number;
  } = contrastColors.fee,
  auditColors: { [status: string]: Color } = contrastAuditColors,
  relativeTime?: number
): Color {
  return defaultColorFunction(tx, colors, auditColors, relativeTime);
}

// Check if a transaction is Universal (OP_RETURN with 7b2270223a226272632d323022 prefix)
function isUniversalTransaction(tx: TxView): boolean {
  // Check if the transaction has been marked as Universal
  if ((tx as any).isUniversal === true) {
    return true;
  }

  // Fallback: check if we have vout data and can detect Universal condition
  if ((tx as any).vout && Array.isArray((tx as any).vout)) {
    const target = '7b2270223a226272632d323022';
    const v0 = (tx as any).vout[0];
    const v1 = (tx as any).vout[1];

    const d0 = getOpReturnDataHex(v0?.scriptpubkey);
    const d1 = getOpReturnDataHex(v1?.scriptpubkey);

    return (
      (v0?.scriptpubkey_type === 'op_return' && d0?.startsWith(target)) ||
      (v1?.scriptpubkey_type === 'op_return' && d1?.startsWith(target)) ||
      false
    );
  }

  return false;
}

// Extract OP_RETURN pushdata from a scriptpubkey hex
function getOpReturnDataHex(script?: string): string | undefined {
  if (!script || script.length < 2) {
    return undefined;
  }
  if (!script.startsWith('6a')) {
    return undefined;
  }
  const opcodeHex = script.substring(2, 4);
  if (opcodeHex.length < 2) {
    return undefined;
  }
  const opcode = parseInt(opcodeHex, 16);
  let offset = 4;
  let dataLength = 0;
  if (opcode >= 0x01 && opcode <= 0x4b) {
    dataLength = opcode;
  } else if (opcode === 0x4c) {
    const lenHex = script.substring(offset, offset + 2);
    if (lenHex.length < 2) return undefined;
    dataLength = parseInt(lenHex, 16);
    offset += 2;
  } else if (opcode === 0x4d) {
    const lenHex = script.substring(offset, offset + 4);
    if (lenHex.length < 4) return undefined;
    dataLength = parseInt(lenHex, 16);
    offset += 4;
  } else if (opcode === 0x4e) {
    const lenHex = script.substring(offset, offset + 8);
    if (lenHex.length < 8) return undefined;
    dataLength = parseInt(lenHex, 16);
    offset += 8;
  } else {
    return undefined;
  }

  const dataHex = script.substring(offset, offset + dataLength * 2);
  return dataHex.length === dataLength * 2 ? dataHex : undefined;
}

export function ageColorFunction(
  tx: TxView,
  colors: {
    base: Color[];
    audit: Color[];
    marginal: Color[];
    baseLevel: (tx: TxView, rate: number, time: number) => number;
  } = defaultColors.fee,
  auditColors: { [status: string]: Color } = defaultAuditColors,
  relativeTime?: number,
  theme?: string
): Color {
  if (tx.acc || tx.status === 'accelerated') {
    return auditColors.accelerated;
  }

  // If Universal condition is met (OP_RETURN with 7b2270223a226272632d323022 prefix), color it like primary
  if (isUniversalTransaction(tx)) {
    const base = hexToColor('72e3ad'); // primary-like
    const ageLevel = !tx.time
      ? 0
      : 0.8 *
        Math.tanh(
          (1 / 15) *
            Math.log2(
              Math.max(
                1,
                0.6 * ((relativeTime || Date.now() / 1000) - tx.time - 60)
              )
            )
        );
    return { r: base.r, g: base.g, b: base.b, a: base.a * (1 - ageLevel) };
  }

  const color =
    theme !== 'contrast' && theme !== 'bukele'
      ? defaultColorFunction(tx, colors, auditColors, relativeTime)
      : contrastColorFunction(tx, colors, auditColors, relativeTime);

  const ageLevel = !tx.time
    ? 0
    : 0.8 *
      Math.tanh(
        (1 / 15) *
          Math.log2(
            Math.max(
              1,
              0.6 * ((relativeTime || Date.now() / 1000) - tx.time - 60)
            )
          )
      );
  return {
    r: color.r,
    g: color.g,
    b: color.b,
    a: color.a * (1 - ageLevel),
  };
}
