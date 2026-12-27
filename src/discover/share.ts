export async function shareProfile(profile: string, text: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 630;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Imagem indisponível.');
  context.fillStyle = '#f6f5f2';
  context.fillRect(0, 0, 1080, 630);
  ['#56846a', '#397ea5', '#8974ab'].forEach((color, index) => {
    context.fillStyle = color;
    context.fillRect(76 + index * 84, 92, 72, 8);
  });
  context.fillStyle = '#12343f';
  context.font = '700 43px Lato, sans-serif';
  context.fillText('BIO-IA™ Discovery', 76, 173);
  context.font = '400 38px Lato, sans-serif';
  context.fillText('Meu perfil de evolução', 76, 279);
  context.font = '700 104px Lato, sans-serif';
  context.fillText(profile, 76, 400);
  context.font = '400 30px Lato, sans-serif';
  context.fillText('Autoavaliação orientativa · Biologia da IA', 76, 535);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Imagem indisponível.');
  const file = new File([blob], 'BIO-IA-Discovery.png', { type: 'image/png' });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      throw error;
    }
  } else {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return true;
}
