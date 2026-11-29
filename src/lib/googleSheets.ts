import type { Member, SamitySettings, SavingsTransaction } from '../types/samity';

export interface SpreadsheetInfo {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetTitles: string[];
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match?.[1]) return match[1];
  return trimmed;
}

function buildLedgerRows(members: Member[], settings: SamitySettings): (string | number)[][] {
  const header = [
    'সিরিয়াল',
    'সদস্যের নাম',
    'English Name',
    'পূর্বের বকেয়া (৳)',
    'সঞ্চয় মাস',
    'চলতি বছরের সঞ্চয় (৳)',
    'পূর্বের জমা (৳)',
    'সর্বমোট জমা (৳)',
  ];

  const memberRows = members.map((m) => [
    m.serial,
    m.name,
    m.englishName,
    m.prevDue,
    m.months,
    m.currentSavings,
    m.prevDeposit,
    m.totalDeposit,
  ]);

  const totalRow = [
    'মোট',
    `${members.length} জন`,
    '',
    settings.totalPrevDue,
    members.reduce((s, m) => s + m.months, 0),
    settings.totalCurrentSavings,
    settings.totalPrevDeposit,
    settings.totalCapital,
  ];

  const summaryRows: (string | number)[][] = [
    [],
    ['সমিতির সারসংক্ষেপ', 'পরিমাণ / তথ্য'],
    ['সর্বমোট বাকি (৳)', settings.totalPrevDue],
    [`বর্তমান ক্যাশ (${settings.cashHolderName}) (৳)`, settings.cashInHand],
    [`চলতি সঞ্চয় বছর`, settings.activeYear ?? 2026],
    ['চলতি বছরের মোট সঞ্চয় (৳)', settings.totalCurrentSavings],
    ['সর্বমোট মূলধন (৳)', settings.totalCapital],
    ['বর্তমান মাসিক সঞ্চয়ের হার (৳)', settings.monthlyRate],
    ['পরবর্তী বছরের মাসিক হার (৳)', settings.nextYearMonthlyRate ?? settings.monthlyRate],
    ['অফিশিয়াল নোটিশ', settings.noticeText],
    ['হালনাগাদ তারিখ', new Date().toLocaleString('bn-BD')],
  ];

  return [header, ...memberRows, totalRow, ...summaryRows];
}

function buildTransactionRows(transactions: SavingsTransaction[]): (string | number)[][] {
  const header = ['তারিখ', 'সদস্য', 'ধরন', 'পরিমাণ (৳)', 'মাস', 'মন্তব্য'];
  const typeMap: Record<SavingsTransaction['type'], string> = {
    deposit: 'মাসিক সঞ্চয় জমা',
    due_payment: 'বকেয়া পরিশোধ',
    adjustment: 'হিসাব সমন্বয়',
  };

  const rows = transactions.map((t) => [
    t.createdAt ? t.createdAt.toDate().toLocaleDateString('bn-BD') : 'সাম্প্রতিক',
    t.memberName,
    typeMap[t.type],
    t.amount,
    t.monthsAdded,
    t.note || '',
  ]);

  return [header, ...rows];
}

export async function fetchSpreadsheetInfo(
  accessToken: string,
  spreadsheetIdOrUrl: string,
): Promise<SpreadsheetInfo> {
  const spreadsheetId = extractSpreadsheetId(spreadsheetIdOrUrl);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheet খুঁজে পাওয়া যায়নি (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as {
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  };

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Google Sheet',
    spreadsheetUrl: data.spreadsheetUrl,
    sheetTitles: (data.sheets || [])
      .map((s) => s.properties?.title || '')
      .filter(Boolean),
  };
}

export async function createSamitySpreadsheet(
  accessToken: string,
  members: Member[],
  settings: SamitySettings,
  transactions: SavingsTransaction[],
): Promise<SpreadsheetInfo> {
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: `বন্ধু সমবায় সমিতি - হিসাব খাতা (${new Date().toISOString().slice(0, 10)})`,
      },
      sheets: [
        { properties: { title: 'সদস্য হিসাব' } },
        { properties: { title: 'লেনদেনের ইতিহাস' } },
      ],
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`নতুন Google Sheet তৈরি করা যায়নি (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  };

  const info: SpreadsheetInfo = {
    spreadsheetId: created.spreadsheetId,
    title: created.properties?.title || 'বন্ধু সমবায় সমিতি',
    spreadsheetUrl: created.spreadsheetUrl,
    sheetTitles: (created.sheets || []).map((s) => s.properties?.title || '').filter(Boolean),
  };

  await writeDataToSheets(
    accessToken,
    info.spreadsheetId,
    info.sheetTitles[0] || 'সদস্য হিসাব',
    info.sheetTitles[1],
    members,
    settings,
    transactions,
  );

  return info;
}

export async function writeDataToSheets(
  accessToken: string,
  spreadsheetId: string,
  primarySheetTitle: string,
  secondarySheetTitle: string | undefined,
  members: Member[],
  settings: SamitySettings,
  transactions: SavingsTransaction[],
): Promise<void> {
  const ledgerValues = buildLedgerRows(members, settings);
  const dataPayload: Array<{ range: string; values: (string | number)[][] }> = [
    {
      range: `'${primarySheetTitle.replace(/'/g, "''")}'!A1`,
      values: ledgerValues,
    },
  ];

  if (secondarySheetTitle) {
    dataPayload.push({
      range: `'${secondarySheetTitle.replace(/'/g, "''")}'!A1`,
      values: buildTransactionRows(transactions),
    });
  }

  // Clear primary range first so stale rows don't linger
  const clearPrimaryRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${primarySheetTitle.replace(/'/g, "''")}'!A1:Z200`)}:clear`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (clearPrimaryRes.status === 401) {
    throw new Error('SHEETS_TOKEN_EXPIRED');
  }

  if (secondarySheetTitle) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${secondarySheetTitle.replace(/'/g, "''")}'!A1:Z200`)}:clear`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );
  }

  const updateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: dataPayload,
      }),
    },
  );

  if (updateRes.status === 401) {
    throw new Error('SHEETS_TOKEN_EXPIRED');
  }

  if (!updateRes.ok) {
    const errText = await updateRes.text();
    throw new Error(`Google Sheet আপডেট ব্যর্থ হয়েছে (${updateRes.status}): ${errText}`);
  }
}
