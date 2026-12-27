import mongoose from 'mongoose';

const mediaAssetSchema = new mongoose.Schema(
  {
    folder: { type: String, default: 'astar-perfumes/products', trim: true },
    filename: { type: String, default: 'upload.jpg', trim: true },
    contentType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    data: { type: Buffer, required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminUser', default: null }
  },
  { timestamps: true }
);

export const MediaAsset = mongoose.model('MediaAsset', mediaAssetSchema);
