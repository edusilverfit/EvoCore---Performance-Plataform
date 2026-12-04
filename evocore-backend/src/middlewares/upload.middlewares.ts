import multer from "multer";
import { AppError } from "../errors/AppError";

export const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024
  },

  fileFilter: (_req, file, cb) => {

    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(file.mimetype)) {
      return cb(
        new AppError(
          "Formato de imagem não suportado.",
          400,
          "INVALID_FILE_TYPE"
        )
      );
    }

    cb(null, true);
  }
});