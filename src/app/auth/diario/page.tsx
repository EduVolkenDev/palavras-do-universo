import { DiarySessionBridge } from '@/components/DiarySessionBridge';

export const metadata = { title: 'Conectando seu Diário | Palavras do Universo', robots: { index: false } };
export default function DiaryAuthenticationPage() {
  return <DiarySessionBridge />;
}
