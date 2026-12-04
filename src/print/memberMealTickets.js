// A mesma largura em pontos usada nas fichas de venda da Sunmi V2.
const width = 384;
const margin = 16;

function ticketImage(job, number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  const ctx = canvas.getContext("2d");
  const rows = [];
  function row(text, size, bold = false) {
    if (!text) return;
    const font = (bold ? "bold " : "") + size + "px sans-serif";
    ctx.font = font;
    let line = "";
    for (const word of text.trim().split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > width - margin * 2) {
        rows.push({ text: line, size, font });
        line = word;
      } else {
        line = next;
      }
    }
    rows.push({ text: line, size, font });
  }
  row("FICHA DE ALMOÇO", 30, true);
  row(job.eventName, 20);
  row(job.name, 28, true);
  if (job.spouse) row("Cônjuge: " + job.spouse, 22);
  row("Anuidade " + job.year + " · " + number + " de 2", 20);
  canvas.height = rows.reduce((height, line) => height + line.size + 10, margin * 2);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, canvas.height);
  ctx.fillStyle = "#000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let y = margin;
  for (const line of rows) {
    ctx.font = line.font;
    ctx.fillText(line.text, width / 2, y + line.size / 2 + 3, width - margin * 2);
    y += line.size + 10;
  }
  ctx.fillRect(margin, canvas.height - 6, width - margin * 2, 2);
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
      await checked(printer.lineWrap({ lines: 2 }), "Confira o avanço do papel.");
    } catch (error) {
      throw Error("Ficha " + (index + 1) + " de 2: " + error.message);
    }
    if (index === 0) await pause(200);
  }
}
