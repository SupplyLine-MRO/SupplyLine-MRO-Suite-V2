// Shared type definitions for SupplyLine MRO Suite V2

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiError {
  error: string;
  details?: unknown;
}

export type UserRole = 'admin' | 'manager' | 'technician' | 'viewer';

export type PurchaseOrderStatus = 'draft' | 'submitted' | 'approved' | 'received' | 'cancelled';

export type WorkOrderStatus = 'open' | 'in_progress' | 'on_hold' | 'completed' | 'cancelled';

export type WorkOrderPriority = 'low' | 'medium' | 'high' | 'critical';

export type EquipmentStatus = 'operational' | 'maintenance' | 'out_of_service' | 'retired';
