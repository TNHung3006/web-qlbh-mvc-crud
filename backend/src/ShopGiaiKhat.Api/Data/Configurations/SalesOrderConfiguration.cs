using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.Data.Configurations;

public class SalesOrderConfiguration : IEntityTypeConfiguration<SalesOrder>
{
    public void Configure(EntityTypeBuilder<SalesOrder> builder)
    {
        builder.ToTable("SalesOrders");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.OrderCode).HasMaxLength(30).IsUnicode(false).IsRequired();
        builder.Property(x => x.Channel).HasConversion<string>().HasMaxLength(20).IsUnicode(false).IsRequired();

        builder.Property(x => x.RecipientName).HasMaxLength(100).IsRequired();
        builder.Property(x => x.RecipientPhone).HasMaxLength(15).IsUnicode(false).IsRequired();
        builder.Property(x => x.ShippingAddress).HasMaxLength(255);
        builder.Property(x => x.Note).HasMaxLength(500);

        builder.Property(x => x.Subtotal).HasColumnType("decimal(18,0)").IsRequired();
        builder.Property(x => x.DiscountAmount).HasColumnType("decimal(18,0)").IsRequired();
        builder.Property(x => x.ShippingFee).HasColumnType("decimal(18,0)").IsRequired();
        builder.Property(x => x.TotalAmount).HasColumnType("decimal(18,0)").IsRequired();

        builder.Property(x => x.VoucherCodeSnapshot).HasMaxLength(32).IsUnicode(false);

        builder.Property(x => x.PaymentMethod).HasConversion<string>().HasMaxLength(20).IsUnicode(false).IsRequired();
        builder.Property(x => x.PaymentStatus).HasConversion<string>().HasMaxLength(20).IsUnicode(false).IsRequired();
        builder.Property(x => x.PaymentTransactionRef).HasMaxLength(100).IsUnicode(false);

        builder.Property(x => x.OrderStatus).HasConversion<string>().HasMaxLength(20).IsUnicode(false).IsRequired();
        builder.Property(x => x.CancelReason).HasMaxLength(255);

        builder.Property(x => x.CashReceived).HasColumnType("decimal(18,0)");
        builder.Property(x => x.ChangeAmount).HasColumnType("decimal(18,0)");

        builder.Property(x => x.CreatedAt).IsRequired();
        builder.Property(x => x.UpdatedAt).IsRequired();

        builder.HasOne(x => x.Customer)
            .WithMany()
            .HasForeignKey(x => x.CustomerId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Staff)
            .WithMany()
            .HasForeignKey(x => x.StaffId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Ward)
            .WithMany()
            .HasForeignKey(x => x.WardId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Voucher)
            .WithMany()
            .HasForeignKey(x => x.VoucherId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(x => x.OrderCode).IsUnique().HasDatabaseName("IX_SalesOrders_OrderCode");
        builder.HasIndex(x => new { x.CustomerId, x.CreatedAt }).HasDatabaseName("IX_SalesOrders_CustomerId_CreatedAt");
        builder.HasIndex(x => new { x.OrderStatus, x.CompletedAt }).HasDatabaseName("IX_SalesOrders_OrderStatus_CompletedAt");
        builder.HasIndex(x => new { x.PaymentStatus, x.PaymentExpiresAt }).HasDatabaseName("IX_SalesOrders_PaymentStatus_PaymentExpiresAt");
    }
}
