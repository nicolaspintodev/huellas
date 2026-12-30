export type ExposureWarningCode = 'phone_in_text' | 'exact_address';

export interface ExposureWarning {
  code: ExposureWarningCode;
  message: string;
}

export function getExposureWarnings(text: string | null | undefined): ExposureWarning[];
