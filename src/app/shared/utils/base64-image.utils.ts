/**
 * Utility functions for detecting and handling base64 encoded images in OP_RETURN data
 */

export interface Base64ImageInfo {
  isBase64Image: boolean;
  mimeType?: string;
  dataUrl?: string;
  base64Data?: string;
}

/**
 * Detects if a text string contains a base64 encoded image data URL
 * Supports: png, jpeg, jpg, gif, webp
 * Handles both formats: data:image/[type];base64, and data:/[type];base64,
 * Also handles cases where the data URL may be on multiple lines or have whitespace
 * 
 * @param text The text to check (typically decoded_text from OP_RETURN)
 * @returns Base64ImageInfo with detection result and parsed data
 */
export function detectBase64Image(text: string): Base64ImageInfo {
  if (!text || typeof text !== 'string') {
    return { isBase64Image: false };
  }

  // First, check if it starts with data: (most common case)
  const trimmed = text.trim();
  
  // Try to find data URL pattern - check both at start and anywhere in string
  // Regex to match:
  // 1. Standard format: data:image/[type];base64,[data]
  // 2. Malformed format: data:/[type];base64,[data] (missing "image/", just has /)
  // Supports: png, jpeg, jpg, gif, webp
  // Capture all base64 characters (A-Z, a-z, 0-9, +, /, =) - greedy match to get all data
  // Updated to handle: data:/jpeg;base64, (with / before type)
  const base64ImageRegex = /data:(?:image\/)?\/?([a-z]+);base64,([A-Za-z0-9+/=]+)/i;
  
  // Try match on original text first (in case it's at the start)
  let match = trimmed.match(base64ImageRegex);
  
  // If no match, try on cleaned text (whitespace removed)
  if (!match) {
    const cleaned = text.replace(/\s+/g, '');
    match = cleaned.match(base64ImageRegex);
  }
  
  if (match) {
    const imageType = match[1].toLowerCase();
    // Remove any remaining whitespace from base64 data
    let base64Data = match[2].replace(/\s+/g, '');
    
    // Validate image type
    const validImageTypes = ['png', 'jpeg', 'jpg', 'gif', 'webp'];
    if (!validImageTypes.includes(imageType)) {
      return { isBase64Image: false };
    }
    
    // Normalize jpg to jpeg
    const normalizedType = imageType === 'jpg' ? 'jpeg' : imageType;
    const mimeType = `image/${normalizedType}`;
    
    // Basic validation: base64 data should not be empty
    // Reduced minimum length requirement to handle smaller images
    if (base64Data && base64Data.length > 10) {
      // Create properly formatted data URL
      const normalizedDataUrl = `data:${mimeType};base64,${base64Data}`;

      return {
        isBase64Image: true,
        mimeType: mimeType,
        dataUrl: normalizedDataUrl, // Use normalized data URL
        base64Data: base64Data
      };
    }
  }

  return { isBase64Image: false };
}

