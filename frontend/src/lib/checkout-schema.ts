import { z } from "zod";

export const VN_PHONE_REGEX = /^(0|\+84)[35789]\d{8}$/;

export const checkoutFormSchema = z.object({
  recipientName: z
    .string()
    .trim()
    .min(2, "Vui lòng nhập họ tên người nhận (ít nhất 2 ký tự)."),
  recipientPhone: z
    .string()
    .trim()
    .regex(VN_PHONE_REGEX, "Số điện thoại Việt Nam không hợp lệ (VD: 0905123456)."),
  provinceId: z.coerce
    .number()
    .int()
    .positive("Vui lòng chọn Tỉnh/Thành phố."),
  wardId: z.coerce
    .number()
    .int()
    .positive("Vui lòng chọn Phường/Xã."),
  shippingAddress: z
    .string()
    .trim()
    .min(5, "Vui lòng nhập địa chỉ giao hàng cụ thể (ít nhất 5 ký tự)."),
  paymentMethod: z.enum(["COD", "VietQR", "VNPay"], {
    message: "Vui lòng chọn phương thức thanh toán.",
  }),
  note: z.string().trim().max(500, "Ghi chú tối đa 500 ký tự.").optional(),
});

export type CheckoutFormValues = z.infer<typeof checkoutFormSchema>;

export const loginFormSchema = z.object({
  username: z.string().trim().min(3, "Vui lòng nhập tên đăng nhập."),
  password: z.string().min(6, "Mật khẩu phải có ít nhất 6 ký tự."),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;

export const registerFormSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3, "Tên đăng nhập ít nhất 3 ký tự.")
      .max(50, "Tên đăng nhập tối đa 50 ký tự.")
      .regex(
        /^[a-zA-Z0-9._-]+$/,
        "Tên đăng nhập chỉ gồm chữ cái, số và các ký tự . _ -"
      ),
    fullName: z.string().trim().min(2, "Vui lòng nhập họ và tên."),
    phone: z
      .string()
      .trim()
      .regex(VN_PHONE_REGEX, "Số điện thoại Việt Nam không hợp lệ."),
    email: z
      .string()
      .trim()
      .email("Email không hợp lệ.")
      .optional()
      .or(z.literal("")),
    password: z.string().min(6, "Mật khẩu phải có ít nhất 6 ký tự."),
    confirmPassword: z.string().min(6, "Vui lòng xác nhận mật khẩu."),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp.",
    path: ["confirmPassword"],
  });

export type RegisterFormValues = z.infer<typeof registerFormSchema>;

export const profileFormSchema = z.object({
  fullName: z.string().trim().min(2, "Vui lòng nhập họ và tên."),
  phone: z
    .string()
    .trim()
    .regex(VN_PHONE_REGEX, "Số điện thoại Việt Nam không hợp lệ."),
  email: z
    .string()
    .trim()
    .email("Email không hợp lệ.")
    .optional()
    .or(z.literal("")),
  address: z.string().trim().max(300, "Địa chỉ tối đa 300 ký tự.").optional(),
  provinceId: z.coerce.number().int().nonnegative().optional(),
  wardId: z.coerce.number().int().nonnegative().optional(),
});

export type ProfileFormValues = z.infer<typeof profileFormSchema>;

export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại."),
    newPassword: z.string().min(6, "Mật khẩu mới ít nhất 6 ký tự."),
    confirmPassword: z.string().min(6, "Vui lòng xác nhận mật khẩu mới."),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp.",
    path: ["confirmPassword"],
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordFormSchema>;
