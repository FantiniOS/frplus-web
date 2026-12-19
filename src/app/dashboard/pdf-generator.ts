import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// Reutilizamos a mesma função de logo do outro relatório
async function getBase64Image(url: string): Promise<{ data: string; width: number; height: number } | null> {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    let finalUrl = url;
    if (url.startsWith('/')) {
      finalUrl = window.location.origin + url;
    }
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        resolve({ data: canvas.toDataURL('image/png'), width: img.width, height: img.height });
      } else {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = finalUrl;
  });
}

function formatCurrency(val: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
}

export interface DashboardPDFData {
  periodName: string;
  chartView?: 'Mensal' | 'Anual' | 'Global';
  usuarioNome: string;
  stats: { totalSales: number; totalOrders: number; newClients: number; totalProducts: number };
  faturamentoData: { total: number; count: number };
  ytdData: { currentYtd: number; previousYtd: number };
  faturamentoAnoAnterior: number;
  topProducts: { name: string; qtd: number; total: number }[];
  topClients: { name: string; qtd: number; total: number }[];
}

export async function generateDashboardPDF(data: DashboardPDFData) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = { left: 14, right: 14 };
  const contentW = pageWidth - margin.left - margin.right;
  let y = 0;

  const dateStr = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timeStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  // PALETA PREMIUM (Baseada no padrão existente Belmont)
  const C = {
    dark: [10, 10, 14] as [number, number, number],
    darkCard: [24, 24, 32] as [number, number, number],
    blue: [37, 99, 235] as [number, number, number],
    cyan: [6, 182, 212] as [number, number, number],
    green: [16, 185, 129] as [number, number, number],
    amber: [245, 158, 11] as [number, number, number],
    orange: [234, 88, 12] as [number, number, number],
    purple: [139, 92, 246] as [number, number, number],
    white: [255, 255, 255] as [number, number, number],
    border: [226, 232, 240] as [number, number, number],
    rowAlt: [248, 250, 252] as [number, number, number],
    bgLight: [255, 255, 255] as [number, number, number],
    textDark: [15, 23, 42] as [number, number, number],
    textBody: [51, 65, 85] as [number, number, number],
    textMuted: [100, 116, 139] as [number, number, number],
    textLight: [203, 213, 225] as [number, number, number],
  };

  const logoBase64 = await getBase64Image('/logo.png');

  const drawHeader = () => {
    doc.setFillColor(C.dark[0], C.dark[1], C.dark[2]);
    doc.rect(0, 0, pageWidth, 42, 'F');
    
    if (logoBase64 && logoBase64.data) {
      doc.addImage(logoBase64.data, 'PNG', margin.left, 8, 40, (40 * logoBase64.height) / logoBase64.width);
    }
    
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(C.white[0], C.white[1], C.white[2]);
    doc.text('RELATÓRIO EXECUTIVO DE DESEMPENHO', pageWidth - margin.right, 14, { align: 'right' });
    
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(C.textLight[0], C.textLight[1], C.textLight[2]);
    doc.text('Painel Central de Indicadores', pageWidth - margin.right, 20, { align: 'right' });
    
    doc.setFontSize(7);
    doc.setTextColor(C.textMuted[0], C.textMuted[1], C.textMuted[2]);
    doc.text(`Período Selecionado: ${data.periodName}`, pageWidth - margin.right, 26, { align: 'right' });
    
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(C.cyan[0], C.cyan[1], C.cyan[2]);
    doc.text(`Gerado por: ${data.usuarioNome} em ${dateStr} às ${timeStr}`, pageWidth - margin.right, 32, { align: 'right' });
    
    doc.setFillColor(C.blue[0], C.blue[1], C.blue[2]);
    doc.rect(0, 38, pageWidth * 0.5, 2, 'F');
    doc.setFillColor(C.cyan[0], C.cyan[1], C.cyan[2]);
    doc.rect(pageWidth * 0.5, 38, pageWidth * 0.5, 2, 'F');
    
    return 48;
  };

  const drawFooter = (pageNum: number, totalPages: number) => {
    const fY = pageHeight - 8;
    doc.setFillColor(C.border[0], C.border[1], C.border[2]);
    doc.rect(margin.left, fY - 3, contentW, 0.3, 'F');
    doc.setFontSize(6);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(C.textMuted[0], C.textMuted[1], C.textMuted[2]);
    doc.text('FRPlus - Gestão Comercial Inteligente', margin.left, fY);
    doc.text('Documento gerado automaticamente.', pageWidth / 2, fY, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.text(String(pageNum) + ' / ' + String(totalPages), pageWidth - margin.right, fY, { align: 'right' });
  };

  y = drawHeader();

  // HEURÍSTICA AVANÇADA
  const crescFaturamento = data.faturamentoAnoAnterior > 0 
    ? ((data.faturamentoData.total - data.faturamentoAnoAnterior) / data.faturamentoAnoAnterior) * 100 
    : 0;
  
  const crescYTD = data.ytdData.previousYtd > 0 
    ? ((data.ytdData.currentYtd - data.ytdData.previousYtd) / data.ytdData.previousYtd) * 100 
    : 0;

  const ticketMedio = data.faturamentoData.count > 0 
    ? data.faturamentoData.total / data.faturamentoData.count 
    : 0;

  const ticketMedioVendas = data.stats.totalOrders > 0 
    ? data.stats.totalSales / data.stats.totalOrders 
    : 0;

  const gapFaturamento = data.stats.totalSales - data.faturamentoData.total;
  const eficienciaFaturamento = data.stats.totalSales > 0 
    ? (data.faturamentoData.total / data.stats.totalSales) * 100 
    : 0;

  const insights = [];
  
  // Função para sortear fragmentos
  const pick = (options: string[]) => options[Math.floor(Math.random() * options.length)];
  
  // 1. Análise Macro (Centenas de variações via combinatória)
  const fFormat = crescFaturamento.toFixed(1);
  const yFormat = crescYTD.toFixed(1);
  const refDate = new Date();
  const refMonthAbbrev = refDate
    .toLocaleDateString('pt-BR', { month: 'short' })
    .replace('.', '')
    .toUpperCase();
  const refMonthLower = refMonthAbbrev.toLowerCase();
  const refMonthRaw = refDate.toLocaleDateString('pt-BR', { month: 'long' });
  const refMonthName = refMonthRaw.charAt(0).toUpperCase() + refMonthRaw.slice(1);

  if (crescFaturamento > 10 && crescYTD > 5) {
    const opening = pick(["A operação registra um momento de tração vigorosa.", "Performance de alto impacto confirmada.", "Ciclo de expansão acelerada detectado.", "Os indicadores financeiros demonstram força comercial exuberante."]);
    const dataTxt = pick([`O salto expressivo de +${fFormat}% em ${refMonthName}`, `O crescimento isolado de +${fFormat}% em ${refMonthName}`, `O avanço consolidado de +${fFormat}% em ${refMonthName}`]);
    const impact = pick([`impulsiona o acumulado anual para +${yFormat}% (YTD)`, `corrobora a forte alta anual de +${yFormat}%`, `alavanca exponencialmente a meta anual (+${yFormat}% YTD)`]);
    const action = pick(["indicando execução perfeita das campanhas.", "colocando a distribuidora em posição de dominância.", "refletindo forte adesão do mercado ao mix."]);
    insights.push(`${opening} ${dataTxt} ${impact}, ${action}`);
  } else if (crescFaturamento > 0 && crescYTD < 0) {
    const opening = pick(["Um claro ponto de inflexão na curva.", "Reação estratégica identificada.", "Sinal fortíssimo de reversão de tendência.", "O período marca uma virada tática importante."]);
    const dataTxt = pick([`A alta de +${fFormat}% em ${refMonthName}`, `O crescimento pontual de +${fFormat}% em ${refMonthName}`, `A resposta positiva de +${fFormat}% em ${refMonthName}`]);
    const impact = pick([`traz um fôlego vital frente à retração acumulada (${yFormat}% YTD).`, `ajuda a estancar o sangramento do ano (${yFormat}% YTD).`, `mitiga significativamente as perdas do histórico anual (${yFormat}% YTD).`]);
    const action = pick(["É crucial dobrar a aposta nos canais que puxaram esse resultado.", "Manter a agressividade atual é imperativo para consolidar a recuperação.", "A diretoria deve capitalizar imediatamente sobre essas táticas recentes."]);
    insights.push(`${opening} ${dataTxt} ${impact} ${action}`);
  } else if (crescFaturamento < 0 && crescYTD > 0) {
    const opening = pick(["Cenário de alerta de curto prazo.", "Desaceleração estratégica detectada.", "Freio transacional inesperado.", "O radar aponta perda momentânea de tração."]);
    const dataTxt = pick([`O recuo de ${fFormat}% em ${refMonthName}`, `A contração pontual de ${fFormat}% em ${refMonthName}`, `A variação negativa de ${fFormat}% em ${refMonthName}`]);
    const impact = pick([`contrasta fortemente com a saúde do ano (+${yFormat}% YTD).`, `acende um farol amarelo, mesmo com o ano superavitário (+${yFormat}% YTD).`, `interrompe a curva ascendente do acumulado (+${yFormat}% YTD).`]);
    const action = pick(["Fundamental auditar imediatamente o pipeline de clientes inativos.", "Medidas corretivas de giro e prospecção devem ser aplicadas.", "É recomendada uma blitz comercial para retomar o ritmo do trimestre."]);
    insights.push(`${opening} ${dataTxt} ${impact} ${action}`);
  } else if (crescFaturamento < -5) {
    const opening = pick(["Cenário de atenção executiva máxima.", "Alerta vermelho acionado nos indicadores.", "Quadro crítico de erosão de mercado.", "Desempenho deficitário alarmante."]);
    const dataTxt = pick([`A retração expressiva de ${Math.abs(crescFaturamento).toFixed(1)}% em ${refMonthName}`, `O tombo de ${Math.abs(crescFaturamento).toFixed(1)}% em ${refMonthName}`, `A queda severa de ${Math.abs(crescFaturamento).toFixed(1)}% em ${refMonthName}`]);
    const impact = pick([`agrava o acumulado anual que já está em ${yFormat}% (YTD).`, `soma-se ao cenário desafiador do acumulado anual (${yFormat}% YTD).`, `evidencia uma perda crônica de penetração no acumulado anual (${yFormat}% YTD).`]);
    const action = pick(["O board deve acionar imediatamente planos de contingência e incentivos agressivos.", "Exige-se intervenção cirúrgica nas políticas de precificação e resgate de carteira.", "Um pente-fino urgente na base de clientes perdidos é inegociável."]);
    insights.push(`${opening} ${dataTxt} ${impact} ${action}`);
  } else {
    const opening = pick(["Comportamento de estabilidade transacional.", "Manutenção de patamar financeiro.", "Desempenho amplamente lateralizado.", "Fase de conservadorismo comercial."]);
    const dataTxt = pick([`A variação suave de ${fFormat}% em ${refMonthName}`, `A leve oscilação de ${fFormat}% em ${refMonthName}`, `O movimento brando de ${fFormat}% em ${refMonthName}`]);
    const impact = pick(["aponta para a zona de estabilidade térmica do negócio.", "revela um período sem flutuações sistêmicas.", "indica uma manutenção madura da carteira atual."]);
    const action = pick(["Ações disruptivas de upsell são necessárias para criar novos picos.", "Novos saltos exigirão inovações no portfólio ou expansão territorial.", "Recomenda-se agressividade em campanhas para inflamar o crescimento."]);
    insights.push(`${opening} ${dataTxt} ${impact} ${action}`);
  }

  // 2. Risco de Portfólio (Mix)
  if (data.topProducts.length > 0) {
    const shareProd = data.faturamentoData.total > 0 ? (data.topProducts[0].total / data.faturamentoData.total) * 100 : 0;
    if (shareProd > 35) {
        const opening = pick(["Vulnerabilidade de mix identificada:", "Risco de curva A extremo:", "Sinalizador de alta alavancagem em SKU único:", "Perigosa concentração de catálogo:"]);
        const dataTxt = pick([`o item "${data.topProducts[0].name}" concentra alarmantes ${shareProd.toFixed(1)}% da receita.`, `exatos ${shareProd.toFixed(1)}% de todo o caixa vêm do produto "${data.topProducts[0].name}".`, `o produto "${data.topProducts[0].name}" engoliu ${shareProd.toFixed(1)}% de todas as saídas do período.`]);
        const action = pick(["Estratégias de pulverização e cross-sell são vitais.", "O portfólio precisa ser oxigenado imediatamente.", "Injetar campanhas de venda casada com itens de cauda longa é a diretriz."]);
        insights.push(`${opening} ${dataTxt} ${action}`);
    }
  }

  // 3. Risco de Cliente (Key-Account)
  if (data.topClients && data.topClients.length > 0) {
    const shareClient = data.faturamentoData.total > 0 ? (data.topClients[0].total / data.faturamentoData.total) * 100 : 0;
    if (shareClient > 25) {
        const opening = pick(["Alerta severo de key-account:", "Forte concentração de risco na carteira:", "Exposição gravíssima ao risco de cliente-âncora:", "Sinal vermelho no compliance comercial:"]);
        const dataTxt = pick([`${shareClient.toFixed(1)}% do giro financeiro está atrelado a "${data.topClients[0].name}".`, `um único cliente ("${data.topClients[0].name}") responde por ${shareClient.toFixed(1)}% da operação.`, `a dependência sobre a conta "${data.topClients[0].name}" atingiu ${shareClient.toFixed(1)}% do caixa.`]);
        const action = pick(["Reforçar as trincheiras contratuais com esta conta é imperativo.", "A rentabilidade corporativa exige a diluição imediata desse peso prospectando no mercado.", "Recomenda-se blindagem total de relacionamento com esse parceiro e ações urgentes de pulverização."]);
        insights.push(`${opening} ${dataTxt} ${action}`);
    }
  }

  let insightText = insights.join(' ');
  if (!insightText) {
      insightText = "O período não apresentou desvios estatísticos significativos que acionassem alertas de intervenção. O volume de operações se manteve dentro das margens e faixas de segurança padrão.";
  }

  // INSIGHTS BOX (Dark Premium)
  // Aumentando a altura da caixa para caber um texto mais robusto
  const insightH = 34;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin.left, y, contentW, insightH, 2, 2, 'F');
  doc.setFillColor(C.cyan[0], C.cyan[1], C.cyan[2]);
  doc.rect(margin.left, y, 2, insightH, 'F');

  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(C.cyan[0], C.cyan[1], C.cyan[2]);
  doc.text('INTELIGÊNCIA HEURÍSTICA (INSIGHTS)', margin.left + 5, y + 6);
  
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(insightText, margin.left + 5, y + 11, { maxWidth: contentW - 10, lineHeightFactor: 1.4 });

  y += insightH + 6;

  // KPIs - 4 CARDS REPLICANDO EXATAMENTE O VISUAL DO SISTEMA
  const cardH = 28;
  const cardGap = 4;
  const cardCount = 4;
  const cardW = (contentW - cardGap * (cardCount - 1)) / cardCount;

  // Extrair o ano atual para as legendas
  const currYear = new Date().getFullYear();
  const prevYear = currYear - 1;

  // Card 1: VOLUME TOTAL (C/ BONIFICAÇÃO)
  const cx1 = margin.left;
  doc.setFillColor(C.bgLight[0], C.bgLight[1], C.bgLight[2]);
  doc.roundedRect(cx1, y, cardW, cardH, 2, 2, 'F');
  doc.setFillColor(C.blue[0], C.blue[1], C.blue[2]);
  doc.rect(cx1, y, 2, cardH, 'F');
  
  doc.setFontSize(5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(C.textMuted[0], C.textMuted[1], C.textMuted[2]);
  doc.text('VOLUME TOTAL (C/ BONIFICAÇÃO)', cx1 + 5, y + 6);
  
  doc.setFontSize(11);
  doc.setTextColor(C.textDark[0], C.textDark[1], C.textDark[2]);
  doc.text(formatCurrency(data.stats.totalSales), cx1 + 5, y + 14);
  
  doc.setFontSize(5.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(C.textMuted[0], C.textMuted[1], C.textMuted[2]);
  doc.text(`${data.stats.totalOrders} pedidos emitidos`, cx1 + 5, y + 22);

  // Card 2: FATURAMENTO LÍQUIDO
  const cx2 = cx1 + cardW + cardGap;
  doc.setFillColor(C.bgLight[0], C.bgLight[1], C.bgLight[2]);
  doc.roundedRect(cx2, y, cardW, cardH, 2, 2, 'F');
  doc.setFillColor(C.green[0], C.green[1], C.green[2]);
  doc.rect(cx2, y, 2, cardH, 'F');
  
  doc.setFontSize(5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(C.textMuted[0], C.textMuted[1], C.textMuted[2]);
  doc.text('FATURAMENTO LÍQUIDO', cx2 + 5, y + 6);
  
  doc.setFontSize(11);
  doc.setTextColor(C.textDark[0], C.textDark[1], C.textDark[2]);
  doc.text(formatCurrency(data.faturamentoData.total), cx2 + 5, y + 14);
  
  doc.setFontSize(4.8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(C.textMuted[0], C.textMuted[1], C.textMuted[2]);
  doc.text('*Exclui bonificações (Base Comissão)', cx2 + 5, y + 22);

  // Card 3: COMPARAÇÃO MÊS ATUAL / COMPARAÇÃO DO MÊS
  const cx3 = cx2 + cardW + cardGap;
  doc.setFillColor(C.bgLight[0], C.bgLight[1], C.bgLight[2]);
  doc.roundedRect(cx3, y, cardW, cardH, 2, 2, 'F');
  doc.setFillColor(C.green[0], C.green[1], C.green[2]);
  doc.rect(cx3, y, 2, cardH, 'F');

  const card3Title =
    data.chartView === 'Mensal'
      ? `COMPARAÇÃO DO MÊS (${refMonthAbbrev})`
      : `COMPARAÇÃO MÊS ATUAL (${refMonthAbbrev})`;
  
  doc.setFontSize(5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(C.textMuted[0], C.textMuted[1], C.textMuted[2]);
  doc.text(card3Title, cx3 + 5, y + 6);
  
  doc.setFontSize(14);
  const colorYoy = crescFaturamento >= 0 ? C.green : [239, 68, 68]; // red-500
  doc.setTextColor(colorYoy[0], colorYoy[1], colorYoy[2]);
  doc.text(`${crescFaturamento > 0 ? '+' : ''}${crescFaturamento.toFixed(1)}%`, cx3 + 5, y + 16);
  
  doc.setFontSize(4.8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(C.textMuted[0], C.textMuted[1], C.textMuted[2]);
  doc.text(`Mês atual vs ${prevYear}`, cx3 + 5, y + 23);
  
  // Desenhar os mini-gráficos de barra
  const barW = 5.5;
  const maxBarH = 8;
  const barBaseY = y + 20;
  const barRightMargin = cx3 + cardW - 3.5;
  const rightBarX = barRightMargin - barW;
  const leftBarX = rightBarX - 9;
  
  // Valores normalizados para o gráfico
  const maxVal = Math.max(data.faturamentoData.total, data.faturamentoAnoAnterior, 1);
  const h1 = (data.faturamentoAnoAnterior / maxVal) * maxBarH;
  const h2 = (data.faturamentoData.total / maxVal) * maxBarH;
  
  // Barra Ano Anterior (Cinza claro)
  doc.setFillColor(C.border[0], C.border[1], C.border[2]);
  doc.rect(leftBarX, barBaseY - h1, barW, h1, 'F');
  doc.setFontSize(4);
  doc.setTextColor(C.textMuted[0], C.textMuted[1], C.textMuted[2]);
  doc.text(`${refMonthLower} ${prevYear}`, leftBarX + barW / 2, barBaseY + 3, { align: 'center' });
  
  // Barra Ano Atual (Verde ou Vermelho)
  doc.setFillColor(colorYoy[0], colorYoy[1], colorYoy[2]);
  doc.rect(rightBarX, barBaseY - h2, barW, h2, 'F');
  doc.text(`${refMonthLower} ${currYear}`, rightBarX + barW / 2, barBaseY + 3, { align: 'center' });

  // Card 4: ACUMULADO DO ANO (YTD)
  const cx4 = cx3 + cardW + cardGap;
  doc.setFillColor(C.bgLight[0], C.bgLight[1], C.bgLight[2]);
  doc.roundedRect(cx4, y, cardW, cardH, 2, 2, 'F');
  doc.setFillColor(C.cyan[0], C.cyan[1], C.cyan[2]);
  doc.rect(cx4, y, 2, cardH, 'F');
  
  doc.setFontSize(5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(C.textMuted[0], C.textMuted[1], C.textMuted[2]);
  doc.text('ACUMULADO DO ANO (YTD)', cx4 + 5, y + 6);
  
  doc.setFontSize(11);
  doc.setTextColor(C.textDark[0], C.textDark[1], C.textDark[2]);
  doc.text(formatCurrency(data.ytdData.currentYtd), cx4 + 5, y + 12);
  
  // Indicador de queda/alta logo abaixo do valor
  const colorYtd = crescYTD >= 0 ? C.green : [239, 68, 68];
  doc.setFontSize(5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(colorYtd[0], colorYtd[1], colorYtd[2]);
  doc.text(`${crescYTD > 0 ? '+' : ''}${crescYTD.toFixed(1)}% vs ano anterior`, cx4 + 5, y + 16);
  
  // Linha divisória do rodapé do card
  doc.setDrawColor(C.border[0], C.border[1], C.border[2]);
  doc.setLineWidth(0.2);
  doc.line(cx4 + 5, y + 20, cx4 + cardW - 5, y + 20);
  
  doc.setFontSize(4.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(C.textMuted[0], C.textMuted[1], C.textMuted[2]);
  doc.text(`${currYear} vs ${prevYear}`, cx4 + 5, y + 24);
  doc.text(`${formatCurrency(data.ytdData.previousYtd)} no anterior`, cx4 + cardW - 5, y + 24, { align: 'right' });

  y += cardH + 8;

  // TABELA TOP PRODUTOS
  doc.setFillColor(C.blue[0], C.blue[1], C.blue[2]);
  doc.rect(margin.left, y, 2.5, 4.5, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(C.textDark[0], C.textDark[1], C.textDark[2]);
  doc.text('PRODUTOS DE MAIOR DESTAQUE', margin.left + 5, y + 4);
  y += 7;

  const tableData = data.topProducts.map((p, i) => [
    String(i + 1),
    p.name,
    String(p.qtd),
    formatCurrency(p.total)
  ]);

  if (tableData.length === 0) {
    tableData.push(['-', 'Nenhum dado encontrado para o periodo', '-', '-']);
  }

  autoTable(doc, {
    startY: y,
    head: [["#", "PRODUTO", "QTD", "TOTAL (R$)"]],
    body: tableData,
    theme: "plain",
    styles: {
      fontSize: 8,
      minCellHeight: 8,
      valign: 'middle',
      textColor: C.textBody,
      lineColor: C.border,
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: C.dark,
      textColor: C.white,
      fontStyle: "bold",
      fontSize: 7,
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: C.rowAlt,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: "center", fontStyle: "bold", textColor: C.textMuted },
      1: { cellWidth: 100, fontStyle: "bold" },
      2: { cellWidth: 25, halign: "center" },
      3: { halign: "right", cellWidth: 47, fontStyle: "bold", textColor: C.blue },
    },
    margin: { top: 30, left: margin.left, right: margin.right, bottom: 15 },
  });

  y = (doc as any).lastAutoTable.finalY + 8;

  // TABELA MELHORES CLIENTES DO PERÍODO
  doc.setFillColor(C.green[0], C.green[1], C.green[2]);
  doc.rect(margin.left, y, 2.5, 4.5, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(C.textDark[0], C.textDark[1], C.textDark[2]);
  doc.text('MELHORES CLIENTES DO PERÍODO', margin.left + 5, y + 4);
  y += 7;

  const tableClientsData = data.topClients.map((c, i) => [
    String(i + 1),
    c.name,
    String(c.qtd),
    formatCurrency(c.total)
  ]);

  if (tableClientsData.length === 0) {
    tableClientsData.push(['-', 'Nenhum dado encontrado para o periodo', '-', '-']);
  }

  autoTable(doc, {
    startY: y,
    head: [["#", "CLIENTE", "PEDIDOS", "TOTAL (R$)"]],
    body: tableClientsData,
    theme: "plain",
    styles: {
      fontSize: 8,
      minCellHeight: 8,
      valign: 'middle',
      textColor: C.textBody,
      lineColor: C.border,
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: C.dark,
      textColor: C.white,
      fontStyle: "bold",
      fontSize: 7,
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: C.rowAlt,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: "center", fontStyle: "bold", textColor: C.textMuted },
      1: { cellWidth: 100, fontStyle: "bold" },
      2: { cellWidth: 25, halign: "center" },
      3: { halign: "right", cellWidth: 47, fontStyle: "bold", textColor: C.green },
    },
    margin: { top: 30, left: margin.left, right: margin.right, bottom: 15 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    drawFooter(i, pageCount);
  }

  const safeName = data.periodName.replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`Relatorio_Executivo_${safeName}.pdf`);
}
