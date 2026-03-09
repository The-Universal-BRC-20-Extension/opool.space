const fs = require("fs");
const path = require("path");

const LOG_TAG = "[copy-resources]";

// Get source and destination from command line arguments
const source = process.argv[2];
const destination = process.argv[3];

if (!source || !destination) {
  console.error(
    `${LOG_TAG} Usage: node copy-resources.js <source> <destination>`
  );
  process.exit(1);
}

const sourcePath = path.resolve(source);
const destPath = path.resolve(destination);

// Check if source exists
if (!fs.existsSync(sourcePath)) {
  console.error(`${LOG_TAG} Error: Source path "${sourcePath}" does not exist`);
  process.exit(1);
}

console.log(`${LOG_TAG} Copying resources from ${sourcePath} to ${destPath}`);

try {
  // Use Node.js native recursive copy (available since Node.js 16+)
  fs.cpSync(sourcePath, destPath, {
    recursive: true,
    force: true,
    // Preserve timestamps
    preserveTimestamps: true,
  });

  console.log(`${LOG_TAG} Successfully copied resources`);
} catch (error) {
  console.error(`${LOG_TAG} Error copying resources:`, error.message);
  process.exit(1);
}
