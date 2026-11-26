/**
 * Career Tarot API Client
 * Kết nối Frontend với API Gateway (/api/v1/tarot/career/interpret).
 */

export interface DrawnCardPayload {
  cardId: string;
  cardName: string;
  isReversed: boolean;
  positionId: string;
  positionName: string;
  datasetInterpretation: string;
  keywords?: string[];
  careerAdvice?: string;
}

export interface CareerTarotInterpretPayload {
  userQuestion?: string;
  spreadType: string;
  cards: DrawnCardPayload[];
}

export interface CardInterpretationItem {
  cardId: string;
  cardName: string;
  isReversed: boolean;
  positionName: string;
  interpretation: string;
}

export interface CareerTarotAiData {
  isAiGenerated: boolean;
  model: string;
  overviewMessage: string;
  cardInterpretations: CardInterpretationItem[];
  opportunitiesAndChallenges: string;
  practicalAdvice: string[];
  careerDirection: string;
  reflectionQuestion: string;
  notice?: string;
}

export interface CareerTarotApiResponse {
  status: string;
  data: CareerTarotAiData;
  message?: string;
}

export async function interpretCareerTarotWithAi(
  payload: CareerTarotInterpretPayload,
  signal?: AbortSignal
): Promise<CareerTarotAiData> {
  const response = await fetch('/api/v1/tarot/career/interpret', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    throw new Error(`Lỗi kết nối máy chủ AI (${response.status})`);
  }

  const json: CareerTarotApiResponse = await response.json();
  if (!json || !json.data) {
    throw new Error('Định dạng phản hồi không hợp lệ từ máy chủ AI');
  }

  return json.data;
}
