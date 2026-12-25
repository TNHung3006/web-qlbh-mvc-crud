using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.Data.Configurations;

public class SalesOrderItemConfiguration : IEntityTypeConfiguration<SalesOrderItem>
{
    public void Configure(EntityTypeBuilder<SalesOrderItem> builder)
    {
        builder.ToTable("SalesOrderItems");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.ProductNameSnapshot).HasMaxLength(200).IsRequired();
        builder.Property(x => x.UnitNameSnapshot).HasMaxLength(50).IsRequired();
        builder.Property(x => x.UnitPriceSnapshot).HasColumnType("decimal(18,0)").IsRequired();
        builder.Property(x => x.CostPriceSnapshot).HasColumnType("decimal(18,0)").IsRequired();
        builder.Property(x => x.Quantity).IsRequired();
        builder.Property(x => x.LineTotal).HasColumnType("decimal(18,0)").IsRequired();

        builder.HasOne(x => x.SalesOrder)
            .WithMany(o => o.Items)
            .HasForeignKey(x => x.SalesOrderId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Product)
            .WithMany()
            .HasForeignKey(x => x.ProductId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(x => x.SalesOrderId).HasDatabaseName("IX_SalesOrderItems_SalesOrderId");
    }
}
