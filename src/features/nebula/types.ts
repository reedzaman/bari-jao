export type NebulaRole = 'user' | 'assistant';

export type NebulaConnectionState = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error';

export type NebulaConversation = {
  conv_id: string;
  title: string;
  updated_at: string;
};

export type NebulaMessageStatus = 'sent' | 'sending' | 'processing' | 'failed';

export type NebulaMessage = {
  id: string;
  role: NebulaRole;
  content: string;
  createdAt: string;
  status: NebulaMessageStatus;
  notification?: string;
};

export type NebulaSocketPayload = {
  contents: {
    role: 'user';
    parts: { text: string }[];
  }[];
  message: {
    role: 'user';
    content: string;
    contents: string;
  };
  meta_data: {
    userID: string;
    threadID: string;
    title: string;
  };
};

export type NebulaChartConfig = {
  type: 'bar' | 'line' | 'pie' | 'doughnut';
  title?: string;
  labels: string[];
  datasets: {
    label?: string;
    data: number[];
    backgroundColor?: string | string[];
    borderColor?: string | string[];
  }[];
};
