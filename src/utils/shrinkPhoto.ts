const AVATAR_SIZE = 400
const LONGEST_DOCUMENT_SIDE = 1800
const JPEG_QUALITY = 0.85

interface PhotoArea {
  left: number
  top: number
  width: number
  height: number
}

async function drawAsJpeg(image: ImageBitmap, area: PhotoArea, width: number, height: number): Promise<File> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const drawing = canvas.getContext('2d')
  if (!drawing) throw new Error('This browser cannot prepare the photo.')

  drawing.fillStyle = 'white'
  drawing.fillRect(0, 0, width, height)
  drawing.drawImage(image, area.left, area.top, area.width, area.height, 0, 0, width, height)

  const jpeg = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
  })
  if (!jpeg) throw new Error('This photo could not be prepared. Try another one.')

  return new File([jpeg], 'photo.jpg', { type: 'image/jpeg' })
}

export async function shrinkPhoto(photo: File): Promise<File> {
  const image = await createImageBitmap(photo)
  const shortestSide = Math.min(image.width, image.height)

  const squareInTheMiddle = {
    left: (image.width - shortestSide) / 2,
    top: (image.height - shortestSide) / 2,
    width: shortestSide,
    height: shortestSide,
  }
  return drawAsJpeg(image, squareInTheMiddle, AVATAR_SIZE, AVATAR_SIZE)
}

export async function shrinkDocument(file: File): Promise<File> {
  const isPdf = file.type === 'application/pdf'
  if (isPdf) return file

  const image = await createImageBitmap(file)
  const longestSide = Math.max(image.width, image.height)
  const scale = Math.min(1, LONGEST_DOCUMENT_SIDE / longestSide)

  const wholePhoto = { left: 0, top: 0, width: image.width, height: image.height }
  return drawAsJpeg(image, wholePhoto, Math.round(image.width * scale), Math.round(image.height * scale))
}
