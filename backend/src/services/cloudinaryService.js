import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';

if (env.isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET
  });
}

export async function uploadImageBuffer(buffer, folder = 'astar-perfumes/products') {
  if (!env.isCloudinaryConfigured) {
    return {
      configured: false,
      url: null,
      publicId: null,
      message: 'Cloudinary is not configured. Provide image URL or configure CLOUDINARY_* env vars.'
    };
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: 'image', transformation: [{ quality: 'auto:best', fetch_format: 'auto' }] },
      (err, result) => {
        if (err) return reject(err);
        resolve({
          configured: true,
          url: result.secure_url,
          publicId: result.public_id
        });
      }
    );
    stream.end(buffer);
  });
}
