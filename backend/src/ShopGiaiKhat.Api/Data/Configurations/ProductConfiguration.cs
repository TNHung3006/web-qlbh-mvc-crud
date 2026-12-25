using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.Data.Configurations;

public class ProductConfiguration : IEntityTypeConfiguration<Product>
{
    public void Configure(EntityTypeBuilder<Product> builder)
    {
        builder.ToTable("Products", t =>
        {
            t.HasCheckConstraint("CK_Products_StockQuantity_NonNegative", "StockQuantity >= 0");
            t.HasCheckConstraint("CK_Products_SalePrice_LessThan_UnitPrice", "SalePrice IS NULL OR SalePrice < UnitPrice");
        });

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Sku).HasMaxLength(32).IsUnicode(false).IsRequired();
        builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
        builder.Property(x => x.Slug).HasMaxLength(220).IsUnicode(false).IsRequired();
        builder.Property(x => x.Description).HasMaxLength(2000);

        builder.Property(x => x.UnitPrice).HasColumnType("decimal(18,0)").IsRequired();
        builder.Property(x => x.SalePrice).HasColumnType("decimal(18,0)");
        builder.Property(x => x.CostPrice).HasColumnType("decimal(18,0)").IsRequired();

        builder.Property(x => x.StockQuantity).IsRequired();
        builder.Property(x => x.LowStockThreshold).HasDefaultValue(20).IsRequired();
        builder.Property(x => x.ImageUrl).HasMaxLength(500);
        builder.Property(x => x.Status).HasConversion<string>().HasMaxLength(20).IsUnicode(false).IsRequired();
        builder.Property(x => x.IsDeleted).HasDefaultValue(false).IsRequired();
        builder.Property(x => x.CreatedAt).IsRequired();
        builder.Property(x => x.UpdatedAt).IsRequired();

        builder.HasOne(x => x.Category)
            .WithMany(c => c.Products)
            .HasForeignKey(x => x.CategoryId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Brand)
            .WithMany(b => b.Products)
            .HasForeignKey(x => x.BrandId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Unit)
            .WithMany(u => u.Products)
            .HasForeignKey(x => x.UnitId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(x => x.Sku).IsUnique().HasDatabaseName("IX_Products_Sku");
        builder.HasIndex(x => x.Slug).IsUnique().HasDatabaseName("IX_Products_Slug");
        builder.HasIndex(x => new { x.CategoryId, x.Status }).HasDatabaseName("IX_Products_CategoryId_Status");
        builder.HasIndex(x => x.Name).HasDatabaseName("IX_Products_Name");

        builder.HasQueryFilter(x => !x.IsDeleted);
    }
}
