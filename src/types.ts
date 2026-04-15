export interface Category {
  id: string;
  uid: string;
  name: string;
  type: 'income' | 'expense';
  icon?: string;
  isDefault?: boolean;
}

export interface Transaction {
  id: string;
  uid: string;
  amount: number;
  type: 'income' | 'expense';
  categoryId: string;
  categoryName: string;
  date: any; // Firestore Timestamp
  note?: string;
  createdAt: any; // Firestore Timestamp
}

export interface UserProfile {
  uid: string;
  email?: string;
  phoneNumber?: string;
  createdAt?: any;
}
