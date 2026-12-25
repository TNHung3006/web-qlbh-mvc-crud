using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.Data.Configurations;

public class InventoryTransactionConfiguration : IEntityTypeConfiguration<InventoryTransaction>
{
    public void Configure(EntityTypeBuilder<InventoryTransaction> builder)
    {
        builder.ToTable("InventoryTransactions");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.ChangeQuantity).IsRequired();
        builder.Property(x => x.StockBefore).IsRequired();
        builder.Property(x => x.StockAfter).IsRequired();
        builder.Property(x => x.Reason).HasConversion<string>().HasMaxLength(30).IsUnicode(false).IsRequired();
        builder.Property(x => x.ReferenceCode).HasMaxLength(30).IsUnicode(false);
        builder.Property(x => x.Note).HasMaxLength(255);
        builder.Property(x => x.CreatedAt).IsRequired();

        builder.HasOne(x => x.Product)
            .WithMany()
            .HasForeignKey(x => x.ProductId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.CreatedByUser)
            .WithMany()
            .HasForeignKey(x => x.CreatedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(x => new { x.ProductId, x.CreatedAt }).HasDatabaseName("IX_InventoryTransactions_ProductId_CreatedAt");
        builder.HasIndex(x => x.ReferenceCode).HasDatabaseName("IX_InventoryTransactions_ReferenceCode");
    }
}
