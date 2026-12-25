const MAX_SIDE = 1600

const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality))

// Makes a photo small enough to keep on the device. Drawing it again also drops hidden
// details, such as where it was taken.
export async function shrinkPhoto(file) {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error("This photo can't be opened. Try a JPEG or PNG.")
  })
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const context = canvas.getContext('2d')
  context.fillStyle = 'white' // for photos with transparent parts
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  // Browsers that can't write WebP return another type instead
  const webp = await toBlob(canvas, 'image/webp', 0.8)
  const blob = webp?.type === 'image/webp' ? webp : await toBlob(canvas, 'image/jpeg', 0.8)
  if (!blob) throw new Error('This photo could not be saved')
  return blob
}
