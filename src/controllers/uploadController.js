
export async function uploadFile(req, res) {
  return res.status(503).json({
    success: false,
    message: "File uploads are temporarily unavailable. Please try again later."
  });
}
