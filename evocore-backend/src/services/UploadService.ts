import cloudinary from "../config/cloudinary";

export class UploadService {

  async uploadImage(
    buffer: Buffer
  ) {

    return new Promise((resolve, reject) => {

      const stream =
        cloudinary.uploader.upload_stream(
          {
            folder: "evocore"
          },

          (error, result) => {

            if (error) {
              return reject(error);
            }

            resolve(result);
          }
        );

      stream.end(buffer);
    });
  }
}