import { drawFrame } from "./ticketBitmap";

const width = 384;
const innerWidth = width - 52;
const ticketHeight = 480; // 60 mm a 8 pontos por milímetro, antes do avanço de corte.

function wrapText(ctx, text, font) {
  ctx.font = font;
  const lines = [];
  let current = "";
  for (const word of String(text ?? "").trim().split(/\s+/)) {
    const next = current ? current + " " + word : word;
    if (current && ctx.measureText(next).width > innerWidth) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

// Prato e talheres em traço preto, sem depender da rede ou de imagens coloridas.
function drawMealIcon(ctx, centerY) {
  ctx.save();
  ctx.translate(width / 2, centerY);
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const radius of [68, 51]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-111, -64);
  ctx.lineTo(-111, -31);
  ctx.quadraticCurveTo(-111, -17, -99, -17);
  ctx.quadraticCurveTo(-87, -17, -87, -31);
  ctx.lineTo(-87, -64);
  ctx.moveTo(-99, -64);
  ctx.lineTo(-99, 64);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(101, -65);
  ctx.quadraticCurveTo(82, -46, 84, 2);
  ctx.lineTo(101, 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(101, -64);
  ctx.lineTo(101, 64);
  ctx.stroke();
  ctx.restore();
}

function ticketImage(job, number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  const ctx = canvas.getContext("2d");
  const name = number === 2 && job.spouse?.trim() ? job.spouse : job.name;
  const nameFont = "bold 42px sans-serif";
  const eventFont = "bold 23px sans-serif";
  const names = wrapText(ctx, name, nameFont);
  const event = wrapText(ctx, job.eventName, eventFont);
  const nameHeight = names.length * 47;
  const eventHeight = event.length * 28;
  const top = 8;
  const bottom = ticketHeight - 18;
  canvas.height = ticketHeight;

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, canvas.height);
  ctx.fillStyle = "#000";
  ctx.strokeStyle = "#000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const text = (value, y, font) => {
    ctx.font = font;
    ctx.fillText(value, width / 2, y, innerWidth);
  };

  drawFrame(ctx, top, bottom);
  text("FICHA DE ALMOÇO", top + 39, "bold 36px sans-serif");
  ctx.fillRect(26, top + 66, innerWidth, 2);
  // Nomes e eventos extensos dividem a mesma área, sem alongar o segundo bilhete.
  const textHeight = nameHeight + eventHeight;
  const textBottom = bottom - 68;
  const nameTop = Math.max(top + 224, textBottom - textHeight);
  drawMealIcon(ctx, (top + 68 + nameTop) / 2);
  ctx.save();
  ctx.translate(0, nameTop);
  ctx.scale(1, textHeight ? (textBottom - nameTop) / textHeight : 1);
  names.forEach((line, i) => text(line, 24 + i * 47, nameFont));
  event.forEach((line, i) => text(line, nameHeight + 15 + i * 28, eventFont));
  ctx.restore();
  ctx.fillRect(26, bottom - 54, innerWidth, 2);
  text("Anuidade " + job.year + " · " + number + " de 2", bottom - 27, "bold 24px sans-serif");
  return canvas.toDataURL("image/png").split(",")[1];
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function checked(operation, message, timeout = 10000) {
  let timer;
  try {
    const result = await Promise.race([
      operation,
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error(message)), timeout); }),
    ]);
    if (!result?.ok) throw Error(result?.error || message);
  } finally {
    clearTimeout(timer);
  }
}

// Chamado dentro da fila compartilhada da impressora. Um erro interrompe o par.
export async function printMemberMealTickets(printer, job) {
  const images = [ticketImage(job, 1), ticketImage(job, 2)];
  for (const [index, base64] of images.entries()) {
    try {
      await checked(printer.connect(), "Sem conexão com a impressora.", 5000);
      await pause(200);
      await checked(printer.initPrinter(), "Falha ao inicializar a impressora.");
      await pause(200);
      await checked(printer.printBitmap({ base64 }), "Falha ao enviar a imagem da ficha.");
      // A última ficha precisa ultrapassar o rasgador sem depender da próxima impressão.
      const feedLines = index === images.length - 1 ? 4 : 2;
      await checked(printer.lineWrap({ lines: feedLines }), "Confira o avanço do papel.");
    } catch (error) {
      throw Error("Ficha " + (index + 1) + " de 2: " + error.message);
    }
    if (index === 0) await pause(200);
  }
}
