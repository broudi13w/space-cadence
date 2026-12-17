async function openPhoto(file) {
  if (file.size > 20000000 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Выбери фото JPG, PNG или WebP до 20 МБ.');
  }
  return createImageBitmap(file).catch(() => {
    throw new Error('Не удалось открыть выбранное фото.');
  });
}

async function prepareTutorPhoto(file) {
  const image = await openPhoto(file);
  try {
    const canvas = document.createElement('canvas');
    const side = Math.min(image.width, image.height);
    canvas.width = canvas.height = Math.min(side, 256);
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
    const photo = canvas.toDataURL('image/jpeg', 0.88);
    return photo.length <= 100000 ? photo : canvas.toDataURL('image/jpeg', 0.72);
  } finally {
    image.close();
  }
}

async function prepareWorkPhoto(file) {
  const image = await openPhoto(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.86, 0.72, 0.57]) {
      const photo = canvas.toDataURL('image/jpeg', quality);
      if (photo.length <= 700000) return photo;
    }
    throw new Error('Фото слишком большое. Попробуй загрузить снимок поменьше.');
  } finally {
    image.close();
  }
}
