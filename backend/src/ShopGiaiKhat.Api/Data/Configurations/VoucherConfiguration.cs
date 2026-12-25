using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.Data.Configurations;

public class VoucherConfiguration : IEntityTypeConfiguration<Voucher>
{
    public void Configure(EntityTypeBuilder<Voucher> builder)
    {
        builder.ToTable("Vouchers");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Code).HasMaxLength(32).IsUnicode(false).IsRequired();
        builder.Property(x => x.Name).HasMaxLength(150).IsRequired();
        builder.Property(x => x.DiscountType).HasConversion<string>().HasMaxLength(20).IsUnicode(false).IsRequired();
        builder.Property(x => x.DiscountValue).HasColumnType("decimal(18,2)").IsRequired();
        builder.Property(x => x.MaxDiscountAmount).HasColumnType("decimal(18,0)");
        builder.Property(x => x.MinOrderAmount).HasColumnType("decimal(18,0)").HasDefaultValue(0m).IsRequired();
        builder.Property(x => x.UsageLimitPerUser).HasDefaultValue(1);
        builder.Property(x => x.UsedCount).HasDefaultValue(0).IsRequired();
        builder.Property(x => x.StartAt).IsRequired();
        builder.Property(x => x.EndAt).IsRequired();
        builder.Property(x => x.IsActive).HasDefaultValue(true).IsRequired();
        builder.Property(x => x.IsDeleted).HasDefaultValue(false).IsRequired();
        builder.Property(x => x.CreatedAt).IsRequired();
        builder.Property(x => x.UpdatedAt).IsRequired();

        builder.HasIndex(x => x.Code).IsUnique().HasDatabaseName("IX_Vouchers_Code");

        builder.HasQueryFilter(x => !x.IsDeleted);
    }
}
